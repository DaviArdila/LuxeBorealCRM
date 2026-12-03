import { Body, Controller, Get, HttpCode, Logger, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { respuestaDesdeZod, respuestaProblema } from '../../../plataforma/documentacion/index.js';
import { ErrorDeAplicacion, type DetalleCampo } from '../../../plataforma/errores/index.js';
import { DocumentarRutaDeAdmin, Roles, UsuarioActual, type PerfilUsuario } from '../../usuarios/index.js';
import { ConsultarProductosAdmin, type ProductoConFotos } from '../aplicacion/consultar-productos-admin.js';
import { CrearProducto } from '../aplicacion/crear-producto.js';
import { EditarProducto } from '../aplicacion/editar-producto.js';
import type { ProductoAdmin } from '../dominio/producto-admin.js';
import type { ErrorProducto } from '../dominio/validar-producto.js';
import {
  esquemaConsultaProductos,
  esquemaCrearProducto,
  esquemaEditarProducto,
  esquemaIdProducto,
  esquemaPaginaProductos,
  esquemaProducto,
  esquemaProductoConFotos,
  type ConsultaProductosQuery,
  type CrearProductoCuerpo,
  type EditarProductoCuerpo,
  type PaginaProductosRespuesta,
  type ProductoConFotosRespuesta,
  type ProductoRespuesta,
} from './esquemas-catalogo.js';

function aRespuesta(producto: ProductoAdmin): ProductoRespuesta {
  const { creado, actualizado, ...resto } = producto;
  return { ...resto, creado: creado.toISOString(), actualizado: actualizado.toISOString() };
}

function aRespuestaConFotos(producto: ProductoConFotos): ProductoConFotosRespuesta {
  const { fotos, ...resto } = producto;
  return { ...aRespuesta(resto), fotos: [...fotos] };
}

/** El `422` nombra cada campo y la regla rota; nunca copia el valor recibido (R14). */
function errorDeProducto(errores: readonly ErrorProducto[]): ErrorDeAplicacion {
  const campos: readonly DetalleCampo[] = errores.map(({ campo }) => ({ campo, problema: 'valor' }));
  return new ErrorDeAplicacion('producto-invalido', { errores: campos, detalle: errores.map((e) => `${e.campo}: ${e.problema}`).join('; ') });
}

/**
 * Productos del catálogo en el back office (CAT16, CAT17, CAT21, CAT22): leen `admin` y `asesor`; escribe solo `admin`
 * (API7). El controlador solo traduce los resultados de los casos de uso a HTTP y a errores de catálogo con códigos
 * estables. Los logs llevan ids y el usuario, nunca un texto del producto ni lo que se busca (R14).
 */
@Controller('catalogo/productos')
@Roles('admin')
export class ProductosController {
  private readonly logger = new Logger(ProductosController.name);

  constructor(
    private readonly consultas: ConsultarProductosAdmin,
    private readonly crear: CrearProducto,
    private readonly editar: EditarProducto,
  ) {}

  @Get()
  @Roles('admin', 'asesor')
  @ApiOperation({ operationId: 'listarProductos', summary: 'Lista los productos con búsqueda por nombre o SKU, filtro de estado y paginación' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaPaginaProductos, { description: 'Una página de productos por nombre, con su portada y el total que cumple el filtro.' })
  @respuestaProblema(400, 'Los parámetros no cumplen el esquema (validacion-fallida).')
  async listarProductos(@Query({ schema: esquemaConsultaProductos }) consulta: ConsultaProductosQuery): Promise<PaginaProductosRespuesta> {
    const { productos, total } = await this.consultas.listar(consulta);
    return { productos: productos.map((p) => ({ ...p, actualizado: p.actualizado.toISOString() })), total };
  }

  @Get(':id')
  @Roles('admin', 'asesor')
  @ApiOperation({ operationId: 'obtenerProducto', summary: 'Lee un producto con sus fotos en orden' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaProductoConFotos, { description: 'El producto con todos sus campos y sus fotos, cada una con su URL.' })
  @respuestaProblema(400, 'El identificador no cumple el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El producto no existe (producto-no-encontrado).')
  async obtenerProducto(@Param('id', { schema: esquemaIdProducto }) id: string): Promise<ProductoConFotosRespuesta> {
    const producto = await this.consultas.obtener(id);
    if (producto === null) throw new ErrorDeAplicacion('producto-no-encontrado');
    return aRespuestaConFotos(producto);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'crearProducto', summary: 'Crea un producto inactivo y sin fotos' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaProducto, { description: 'El producto creado: inactivo, sin fotos y con su versión `actualizado`.', status: 201 })
  @respuestaProblema(400, 'El cuerpo no cumple el esquema (validacion-fallida).')
  @respuestaProblema(409, 'Ya existe un producto con ese SKU (sku-duplicado).')
  @respuestaProblema(422, 'El producto incumple las reglas de CAT15; cada campo viene en `errores` (producto-invalido).')
  async crearProducto(@Body({ schema: esquemaCrearProducto }) cuerpo: CrearProductoCuerpo, @UsuarioActual() usuario: PerfilUsuario): Promise<ProductoRespuesta> {
    const resultado = await this.crear.ejecutar({
      sku: cuerpo.sku ?? '',
      nombre: cuerpo.nombre ?? '',
      descripcionCorta: cuerpo.descripcionCorta ?? '',
      descripcionLarga: cuerpo.descripcionLarga ?? '',
      precioCop: cuerpo.precioCop ?? 0,
      pesoGramos: cuerpo.pesoGramos,
      largoMm: cuerpo.largoMm,
      anchoMm: cuerpo.anchoMm,
      altoMm: cuerpo.altoMm,
    });
    if (!resultado.ok) {
      if (resultado.razon === 'sku-duplicado') throw new ErrorDeAplicacion('sku-duplicado');
      throw errorDeProducto(resultado.errores);
    }
    this.logger.log({ evento: 'catalogo.producto-creado', productoId: resultado.producto.id, usuarioId: usuario.id });
    return aRespuesta(resultado.producto);
  }

  @Patch(':id')
  @HttpCode(200)
  @ApiOperation({ operationId: 'editarProducto', summary: 'Edita, activa o desactiva un producto con bloqueo optimista' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaProducto, { description: 'El producto guardado, con su nueva versión `actualizado`.' })
  @respuestaProblema(400, 'El identificador o el cuerpo no cumplen el esquema; el SKU no se edita (validacion-fallida).')
  @respuestaProblema(404, 'El producto no existe (producto-no-encontrado).')
  @respuestaProblema(409, 'Otro admin lo cambió antes (producto-modificado) o se activa sin fotos (producto-sin-fotos).')
  @respuestaProblema(422, 'El resultado incumple las reglas de CAT15 (producto-invalido).')
  async editarProducto(
    @Param('id', { schema: esquemaIdProducto }) id: string,
    @Body({ schema: esquemaEditarProducto }) cuerpo: EditarProductoCuerpo,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<ProductoRespuesta> {
    const { actualizado, ...cambios } = cuerpo;
    const resultado = await this.editar.ejecutar(id, { ...cambios, actualizado: new Date(actualizado) });
    if (!resultado.ok) {
      if (resultado.razon === 'invalido') throw errorDeProducto(resultado.errores);
      throw new ErrorDeAplicacion(
        resultado.razon === 'inexistente' ? 'producto-no-encontrado' : resultado.razon === 'modificado' ? 'producto-modificado' : 'producto-sin-fotos',
      );
    }
    this.logger.log({ evento: 'catalogo.producto-editado', productoId: id, usuarioId: usuario.id, campos: Object.keys(cambios) });
    return aRespuesta(resultado.producto);
  }
}
