import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { respuestaDesdeZod, respuestaProblema } from '../../../plataforma/documentacion/index.js';
import { ErrorDeAplicacion } from '../../../plataforma/errores/index.js';
import { DocumentarRutaDeAdmin, Roles } from '../../usuarios/index.js';
import { REPOSITORIO_GEOGRAFIA, type RepositorioGeografia } from '../puertos/repositorio-geografia.js';

const esquemaLugar = z.object({ id: z.string(), nombre: z.string() });
const esquemaListaLugares = z.array(esquemaLugar);
const esquemaCodigoDepartamento = z.string().regex(/^\d{2}$/);

type Lugar = z.infer<typeof esquemaLugar>;

/** Los selectores del back office piden la lista al abrirse; el catálogo DANE solo cambia con la semilla (D4). */
const CACHE_LISTAS = 'private, max-age=3600';

const porNombre = (a: Lugar, b: Lugar): number => a.nombre.localeCompare(b.nombre, 'es');

/**
 * Lectura de departamentos y ciudades para los selectores del back office (GEO1): solo `admin`, ordenadas por nombre y sin
 * escribir nada. Los códigos DANE son lo que el cliente manda de vuelta (D4).
 */
@Controller('geografia/departamentos')
@Roles('admin')
export class GeografiaController {
  constructor(@Inject(REPOSITORIO_GEOGRAFIA) private readonly geografia: RepositorioGeografia) {}

  @Get()
  @Header('Cache-Control', CACHE_LISTAS)
  @ApiOperation({ operationId: 'listarDepartamentos', summary: 'Lista los departamentos con su código DANE, por nombre' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaListaLugares, { description: 'Los departamentos ordenados por nombre.' })
  async listarDepartamentos(): Promise<Lugar[]> {
    const departamentos = await this.geografia.listarDepartamentos();
    return departamentos.map(({ id, nombre }) => ({ id, nombre })).sort(porNombre);
  }

  @Get(':id/ciudades')
  @Header('Cache-Control', CACHE_LISTAS)
  @ApiOperation({ operationId: 'listarCiudadesDeDepartamento', summary: 'Lista las ciudades de un departamento, por nombre' })
  @DocumentarRutaDeAdmin({ mutacion: false })
  @respuestaDesdeZod(esquemaListaLugares, { description: 'Las ciudades del departamento ordenadas por nombre.' })
  @respuestaProblema(400, 'El código no cumple el esquema (validacion-fallida).')
  @respuestaProblema(404, 'El departamento no existe (departamento-no-encontrado).')
  async listarCiudades(@Param('id', { schema: esquemaCodigoDepartamento }) id: string): Promise<Lugar[]> {
    const departamentos = await this.geografia.listarDepartamentos();
    if (!departamentos.some((departamento) => departamento.id === id)) throw new ErrorDeAplicacion('departamento-no-encontrado');
    const ciudades = await this.geografia.listarCiudadesDe(id);
    return ciudades.map(({ id: ciudadId, nombre }) => ({ id: ciudadId, nombre })).sort(porNombre);
  }
}
