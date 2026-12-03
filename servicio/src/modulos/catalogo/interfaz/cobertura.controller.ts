import { Body, Controller, Delete, Get, HttpCode, Logger, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import { respuestaDesdeZod, respuestaProblema } from '../../../plataforma/documentacion/index.js';
import { ErrorDeAplicacion, type DetalleCampo } from '../../../plataforma/errores/index.js';
import { DocumentarRutaDeAdmin, Roles, UsuarioActual, type PerfilUsuario } from '../../usuarios/index.js';
import { AdministrarCobertura } from '../aplicacion/administrar-cobertura.js';
import type { ZonaAdmin } from '../dominio/tarifa-admin.js';
import { esquemaCuerpoZona, esquemaIdEnvio, esquemaListaZonas, esquemaZona, type CuerpoZona, type ZonaRespuesta } from './esquemas-envio.js';

const aRespuesta = (zona: ZonaAdmin): ZonaRespuesta => ({ ...zona });

/**
 * Zonas sin cobertura en el back office (CAT25, CAT26): solo `admin`. Los logs llevan ids y el usuario, nunca el motivo (R14).
 */
@Controller('catalogo/cobertura')
@Roles('admin')
export class CoberturaController {
  private readonly logger = new Logger(CoberturaController.name);

  constructor(private readonly cobertura: AdministrarCobertura) {}

  @Get()
  @ApiOperation({ operationId: 'listarCobertura', summary: 'Lista las zonas sin cobertura por departamento y ciudad' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaListaZonas, { description: 'Las zonas excluidas con el nombre de su departamento y, si la tienen, de su ciudad.' })
  async listarCobertura(): Promise<ZonaRespuesta[]> {
    return (await this.cobertura.listar()).map(aRespuesta);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'agregarZonaSinCobertura', summary: 'Excluye un departamento entero o una de sus ciudades' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @respuestaDesdeZod(esquemaZona, { description: 'La zona agregada.', status: 201 })
  @respuestaProblema(400, 'El cuerpo no cumple el esquema (validacion-fallida).')
  @respuestaProblema(409, 'La zona ya estaba excluida (zona-duplicada).')
  @respuestaProblema(422, 'El departamento o la ciudad no existen, la ciudad es de otro departamento o el motivo pasa de 120 caracteres (zona-invalida).')
  async agregarZona(@Body({ schema: esquemaCuerpoZona }) cuerpo: CuerpoZona, @UsuarioActual() usuario: PerfilUsuario): Promise<ZonaRespuesta> {
    const resultado = await this.cobertura.agregar({ departamentoId: cuerpo.departamentoId, ciudadId: cuerpo.ciudadId ?? null, motivo: cuerpo.motivo });
    if (!resultado.ok) {
      if (resultado.razon === 'duplicada') throw new ErrorDeAplicacion('zona-duplicada');
      const campos: readonly DetalleCampo[] = resultado.errores.map(({ campo }) => ({ campo, problema: 'valor' }));
      throw new ErrorDeAplicacion('zona-invalida', { errores: campos, detalle: resultado.errores.map((e) => `${e.campo}: ${e.problema}`).join('; ') });
    }
    this.logger.log({ evento: 'catalogo.zona-agregada', zonaId: resultado.zona.id, usuarioId: usuario.id });
    return aRespuesta(resultado.zona);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'quitarZonaSinCobertura', summary: 'Quita una zona sin cobertura' })
  @DocumentarRutaDeAdmin({ mutacion: true })
  @ApiNoContentResponse({ description: 'La zona se quitó.' })
  @respuestaProblema(400, 'El identificador no cumple el esquema (validacion-fallida).')
  @respuestaProblema(404, 'La zona no existe (zona-no-encontrada).')
  async quitarZona(@Param('id', { schema: esquemaIdEnvio }) id: string, @UsuarioActual() usuario: PerfilUsuario): Promise<void> {
    if (!(await this.cobertura.quitar(id))) throw new ErrorDeAplicacion('zona-no-encontrada');
    this.logger.log({ evento: 'catalogo.zona-quitada', zonaId: id, usuarioId: usuario.id });
  }
}
