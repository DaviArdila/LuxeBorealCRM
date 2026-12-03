import { Body, Controller, Delete, Get, HttpCode, Logger, Param, Post, Put } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { respuestaDesdeZod, respuestaProblema } from '../../../plataforma/documentacion/index.js';
import { ErrorDeAplicacion, type DetalleCampo } from '../../../plataforma/errores/index.js';
import { DocumentarRutaDeAdmin, Roles, UsuarioActual, type PerfilUsuario } from '../../usuarios/index.js';
import { AdministrarTarifas, type ResultadoTarifa } from '../aplicacion/administrar-tarifas.js';
import type { TarifaAdmin } from '../dominio/tarifa-admin.js';
import type { DatosTarifa } from '../dominio/validar-tarifa.js';
import { esquemaCuerpoTarifa, esquemaIdEnvio, esquemaListaTarifas, esquemaTarifa, type CuerpoTarifa, type TarifaRespuesta } from './esquemas-envio.js';

/** Un campo ausente cuenta como inválido y lo dice el dominio (`NaN` no es entero), no un `400`. */
function aDatos(cuerpo: CuerpoTarifa): DatosTarifa {
  return {
    departamentoId: cuerpo.departamentoId ?? null,
    ciudadId: cuerpo.ciudadId ?? null,
    pesoMinG: cuerpo.pesoMinG ?? Number.NaN,
    pesoMaxG: cuerpo.pesoMaxG ?? null,
    rangoMinCop: cuerpo.rangoMinCop ?? Number.NaN,
    rangoMaxCop: cuerpo.rangoMaxCop ?? Number.NaN,
    diasMin: cuerpo.diasMin ?? Number.NaN,
    diasMax: cuerpo.diasMax ?? Number.NaN,
    contraentregaDisponible: cuerpo.contraentregaDisponible,
  };
}

const aRespuesta = (tarifa: TarifaAdmin): TarifaRespuesta => ({ ...tarifa });

/** El `422` nombra cada campo y la regla rota; nunca copia el valor recibido (R14). */
function tarifaInvalida(resultado: Extract<ResultadoTarifa, { ok: false; razon: 'invalida' }>): ErrorDeAplicacion {
  const campos: readonly DetalleCampo[] = resultado.errores.map(({ campo }) => ({ campo, problema: 'valor' }));
  return new ErrorDeAplicacion('tarifa-invalida', { errores: campos, detalle: resultado.errores.map((e) => `${e.campo}: ${e.problema}`).join('; ') });
}

function tarifaDe(resultado: ResultadoTarifa): TarifaRespuesta {
  if (resultado.ok) return aRespuesta(resultado.tarifa);
  if (resultado.razon === 'inexistente') throw new ErrorDeAplicacion('tarifa-no-encontrada');
  throw tarifaInvalida(resultado);
}

/**
 * Tarifas de envío en el back office (CAT24, CAT26): solo `admin`. El controlador traduce los resultados de
 * `AdministrarTarifas` a HTTP y a errores con códigos estables. Los logs llevan ids y el usuario (R14).
 */
@Controller('catalogo/tarifas')
@Roles('admin')
export class TarifasController {
  private readonly logger = new Logger(TarifasController.name);

  constructor(private readonly tarifas: AdministrarTarifas) {}

  @Get()
  @ApiOperation({ operationId: 'listarTarifas', summary: 'Lista las tarifas de envío: nacionales, luego por departamento y ciudad' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaListaTarifas, { description: 'Todas las tarifas con su destino, en el orden de especificidad.' })
  async listarTarifas(): Promise<TarifaRespuesta[]> {
    return (await this.tarifas.listar()).map(aRespuesta);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'crearTarifa', summary: 'Crea una tarifa de envío' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaTarifa, { description: 'La tarifa creada.', status: 201 })
  @respuestaProblema(400, 'El cuerpo no cumple el esquema (validacion-fallida).')
  @respuestaProblema(422, 'La tarifa incumple las reglas de CAT23; cada campo viene en `errores` (tarifa-invalida).')
  async crearTarifa(@Body({ schema: esquemaCuerpoTarifa }) cuerpo: CuerpoTarifa, @UsuarioActual() usuario: PerfilUsuario): Promise<TarifaRespuesta> {
    const tarifa = tarifaDe(await this.tarifas.crear(aDatos(cuerpo)));
    this.logger.log({ evento: 'catalogo.tarifa-creada', tarifaId: tarifa.id, usuarioId: usuario.id });
    return tarifa;
  }

  @Put(':id')
  @HttpCode(200)
  @ApiOperation({ operationId: 'reemplazarTarifa', summary: 'Reemplaza todos los campos de una tarifa de envío' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaTarifa, { description: 'La tarifa guardada.' })
  @respuestaProblema(400, 'El identificador o el cuerpo no cumplen el esquema (validacion-fallida).')
  @respuestaProblema(404, 'La tarifa no existe (tarifa-no-encontrada).')
  @respuestaProblema(422, 'La tarifa incumple las reglas de CAT23 (tarifa-invalida).')
  async reemplazarTarifa(
    @Param('id', { schema: esquemaIdEnvio }) id: string,
    @Body({ schema: esquemaCuerpoTarifa }) cuerpo: CuerpoTarifa,
    @UsuarioActual() usuario: PerfilUsuario,
  ): Promise<TarifaRespuesta> {
    const tarifa = tarifaDe(await this.tarifas.reemplazar(id, aDatos(cuerpo)));
    this.logger.log({ evento: 'catalogo.tarifa-reemplazada', tarifaId: id, usuarioId: usuario.id });
    return tarifa;
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'borrarTarifa', summary: 'Borra una tarifa de envío' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @ApiNoContentResponse({ description: 'La tarifa se borró.' })
  @respuestaProblema(400, 'El identificador no cumple el esquema (validacion-fallida).')
  @respuestaProblema(404, 'La tarifa no existe (tarifa-no-encontrada).')
  async borrarTarifa(@Param('id', { schema: esquemaIdEnvio }) id: string, @UsuarioActual() usuario: PerfilUsuario): Promise<void> {
    if (!(await this.tarifas.borrar(id))) throw new ErrorDeAplicacion('tarifa-no-encontrada');
    this.logger.log({ evento: 'catalogo.tarifa-borrada', tarifaId: id, usuarioId: usuario.id });
  }
}
