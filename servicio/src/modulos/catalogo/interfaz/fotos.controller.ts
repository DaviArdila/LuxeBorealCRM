import { Body, Controller, Delete, HttpCode, Logger, Param, Patch, Post, Put, UploadedFile, UseFilters, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { respuestaDesdeZod, respuestaProblema } from '../../../plataforma/documentacion/index.js';
import { ErrorDeAplicacion } from '../../../plataforma/errores/index.js';
import { DocumentarRutaDeAdmin, Roles, UsuarioActual, type PerfilUsuario } from '../../usuarios/index.js';
import { ConsultarProductosAdmin } from '../aplicacion/consultar-productos-admin.js';
import { GestionarFotos, type ResultadoFotos } from '../aplicacion/gestionar-fotos.js';
import { SubirFoto } from '../aplicacion/subir-foto.js';
import { ANGULOS_FOTO } from '../dominio/angulo-foto.js';
import { FiltroArchivoMuyGrande } from './filtro-archivo-muy-grande.js';
import {
  esquemaEditarFoto,
  esquemaFoto,
  esquemaIdFoto,
  esquemaIdProducto,
  esquemaListaFotos,
  esquemaOrdenFotos,
  esquemaSubirFoto,
  type EditarFotoCuerpo,
  type FotoRespuesta,
  type ListaFotosRespuesta,
  type OrdenFotosCuerpo,
} from './esquemas-catalogo.js';

/** Tope del archivo subido (D4): se corta en el interceptor, antes de leerlo entero. */
const MAX_BYTES_FOTO = 10 * 1024 * 1024;

/** Lo único que se usa del archivo que entrega multer en memoria; el paquete de tipos de multer no es dependencia. */
interface ArchivoSubido {
  readonly buffer: Buffer;
}

/**
 * Fotos de los productos en el back office (CAT19, CAT20, CAT21): solo `admin` (API7). El controlador traduce los
 * resultados de los casos de uso a HTTP y a errores de catálogo con códigos estables. Los logs llevan ids y el usuario,
 * nunca el nombre del archivo ni textos (R14).
 */
@Controller('catalogo/productos/:id/fotos')
@Roles('admin')
export class FotosController {
  private readonly logger = new Logger(FotosController.name);

  constructor(
    private readonly subir: SubirFoto,
    private readonly gestionar: GestionarFotos,
    private readonly consultas: ConsultarProductosAdmin,
  ) {}

  @Post()
  @HttpCode(201)
  @UseFilters(FiltroArchivoMuyGrande)
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES_FOTO, files: 1 } }))
  @ApiOperation({ operationId: 'subirFoto', summary: 'Sube una foto al final del producto; la primera queda como portada' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo'],
      properties: {
        archivo: { type: 'string', format: 'binary', description: 'Imagen JPEG, PNG o WebP de hasta 10 MB.' },
        angulo: { type: 'string', enum: [...ANGULOS_FOTO], description: 'Ángulo que muestra la foto; opcional.' },
      },
    },
  })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaFoto, { description: 'La foto guardada, ya redimensionada.', status: 201 })
  @respuestaProblema(400, 'El identificador o el cuerpo no cumplen el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El producto no existe (producto-no-encontrado).')
  @respuestaProblema(409, 'El producto ya tiene 6 fotos (limite-fotos).')
  @respuestaProblema(413, 'El archivo pesa más de 10 MB (archivo-muy-grande).')
  @respuestaProblema(422, 'El archivo no es una imagen admitida o el ángulo no existe (foto-invalida).')
  async subirFoto(
    @Param('id', { schema: esquemaIdProducto }) id: string,
    @UploadedFile() archivo: ArchivoSubido | undefined,
    // Sin `schema` en `@Body`: el esquema de zod taparía el `multipart/form-data` con `archivo` que documenta `@ApiBody`.
    @Body() cuerpo: unknown,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<FotoRespuesta> {
    const datos = esquemaSubirFoto.safeParse(cuerpo);
    if (!datos.success) throw new ErrorDeAplicacion('validacion-fallida', { errores: [{ campo: 'angulo', problema: 'formato' }] });
    if (archivo === undefined) throw new ErrorDeAplicacion('foto-invalida', { detalle: 'Falta el archivo en el campo «archivo».' });
    const resultado = await this.subir.ejecutar(id, archivo.buffer, datos.data.angulo);
    if (!resultado.ok) {
      if (resultado.razon === 'invalida') throw new ErrorDeAplicacion('foto-invalida', { detalle: resultado.motivo });
      throw new ErrorDeAplicacion(resultado.razon === 'inexistente' ? 'producto-no-encontrado' : 'limite-fotos');
    }
    this.logger.log({ evento: 'catalogo.foto-subida', productoId: id, fotoId: resultado.foto.id, usuarioId: usuario.id });
    const [foto] = await this.consultas.conUrl([resultado.foto]);
    if (foto === undefined) throw new Error('la foto subida no se pudo presentar');
    return foto;
  }

  @Put('orden')
  @HttpCode(200)
  @ApiOperation({ operationId: 'ordenarFotos', summary: 'Guarda el orden de las fotos con la lista completa de sus identificadores' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaListaFotos, { description: 'Las fotos en el orden nuevo.' })
  @respuestaProblema(400, 'El cuerpo no cumple el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El producto no existe (producto-no-encontrado).')
  @respuestaProblema(422, 'La lista no coincide con las fotos del producto (orden-fotos-invalido).')
  async ordenarFotos(
    @Param('id', { schema: esquemaIdProducto }) id: string,
    @Body({ schema: esquemaOrdenFotos }) cuerpo: OrdenFotosCuerpo,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<ListaFotosRespuesta> {
    const respuesta = await this.responder(await this.gestionar.ordenar(id, cuerpo.ids));
    this.logger.log({ evento: 'catalogo.fotos-ordenadas', productoId: id, usuarioId: usuario.id });
    return respuesta;
  }

  @Patch(':fotoId')
  @HttpCode(200)
  @ApiOperation({ operationId: 'editarFoto', summary: 'Cambia el ángulo de una foto o la marca como portada' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaListaFotos, { description: 'Las fotos del producto con el cambio aplicado.' })
  @respuestaProblema(400, 'El identificador o el cuerpo no cumplen el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El producto o la foto no existe (producto-no-encontrado).')
  @respuestaProblema(422, 'El ángulo no es uno de los admitidos (foto-invalida).')
  async editarFoto(
    @Param('id', { schema: esquemaIdProducto }) id: string,
    @Param('fotoId', { schema: esquemaIdFoto }) fotoId: string,
    @Body({ schema: esquemaEditarFoto }) cuerpo: EditarFotoCuerpo,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<ListaFotosRespuesta> {
    let resultado: ResultadoFotos | undefined;
    if (cuerpo.angulo !== undefined) resultado = await this.gestionar.cambiarAngulo(id, fotoId, cuerpo.angulo);
    if (cuerpo.esPortada === true && (resultado === undefined || resultado.ok)) resultado = await this.gestionar.marcarPortada(id, fotoId);
    if (resultado === undefined) throw new Error('el cuerpo validado no trae ningún cambio');
    const respuesta = await this.responder(resultado);
    this.logger.log({ evento: 'catalogo.foto-editada', productoId: id, fotoId, usuarioId: usuario.id });
    return respuesta;
  }

  @Delete(':fotoId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'borrarFoto', summary: 'Borra una foto; si era la portada, la siguiente pasa a serlo' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @ApiNoContentResponse({ description: 'La foto se borró.' })
  @respuestaProblema(400, 'Los identificadores no cumplen el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El producto o la foto no existe (producto-no-encontrado).')
  @respuestaProblema(409, 'Es la última foto de un producto activo (producto-sin-fotos).')
  async borrarFoto(
    @Param('id', { schema: esquemaIdProducto }) id: string,
    @Param('fotoId', { schema: esquemaIdFoto }) fotoId: string,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<void> {
    const resultado = await this.gestionar.borrar(id, fotoId);
    if (!resultado.ok) throw new ErrorDeAplicacion(resultado.razon === 'inexistente' ? 'producto-no-encontrado' : 'producto-sin-fotos');
    this.logger.log({ evento: 'catalogo.foto-borrada', productoId: id, fotoId, usuarioId: usuario.id });
  }

  private async responder(resultado: ResultadoFotos): Promise<ListaFotosRespuesta> {
    if (resultado.ok) return { fotos: [...(await this.consultas.conUrl(resultado.fotos))] };
    if (resultado.razon === 'invalida') throw new ErrorDeAplicacion('foto-invalida', { detalle: resultado.motivo });
    throw new ErrorDeAplicacion(resultado.razon === 'inexistente' ? 'producto-no-encontrado' : 'orden-fotos-invalido');
  }
}
