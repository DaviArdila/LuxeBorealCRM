import { Inject, Injectable } from '@nestjs/common';
import { REPOSITORIO_GEOGRAFIA, type RepositorioGeografia } from '../../geografia/index.js';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import type { ZonaAdmin } from '../dominio/tarifa-admin.js';
import { validarZona, type DatosZonaEntrada, type ErrorZona } from '../dominio/validar-zona.js';
import { REPOSITORIO_ENVIO_ADMIN, type RepositorioEnvioAdmin } from '../puertos/repositorio-envio-admin.js';

export type ResultadoZona =
  | { readonly ok: true; readonly zona: ZonaAdmin }
  | { readonly ok: false; readonly razon: 'duplicada' }
  | { readonly ok: false; readonly razon: 'invalida'; readonly errores: readonly ErrorZona[] };

/**
 * Lista, agrega y quita las zonas sin cobertura (CAT25). Comprueba el departamento y la ciudad con `REPOSITORIO_GEOGRAFIA`
 * y deja la repetición a la restricción única de la base. Como la cotización lee la base en cada llamada (D3), el cambio rige
 * en la siguiente. La interfaz traduce `duplicada` a `409 zona-duplicada`, `invalida` a `422 zona-invalida` y una zona que no
 * existe a `404 zona-no-encontrada`. Nunca escribe textos en logs (R14).
 */
@Injectable()
export class AdministrarCobertura {
  constructor(
    @Inject(REPOSITORIO_ENVIO_ADMIN) private readonly repositorio: RepositorioEnvioAdmin,
    @Inject(REPOSITORIO_GEOGRAFIA) private readonly geografia: RepositorioGeografia,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  listar(): Promise<readonly ZonaAdmin[]> {
    return this.repositorio.listarZonas();
  }

  async agregar(datos: DatosZonaEntrada): Promise<ResultadoZona> {
    const departamentos = await this.geografia.listarDepartamentos();
    const departamentoExiste = departamentos.some((departamento) => departamento.id === datos.departamentoId);
    const ciudadEsDelDepartamento =
      datos.ciudadId === null || !departamentoExiste
        ? true
        : (await this.geografia.listarCiudadesDe(datos.departamentoId)).some((ciudad) => ciudad.id === datos.ciudadId);

    const validacion = validarZona(datos, { departamentoExiste, ciudadEsDelDepartamento });
    if (!validacion.valido) return { ok: false, razon: 'invalida', errores: validacion.errores };

    const resultado = await this.repositorio.agregarZona(validacion.valor, this.clock.ahora());
    return resultado === 'duplicada' ? { ok: false, razon: 'duplicada' } : { ok: true, zona: resultado };
  }

  quitar(id: string): Promise<boolean> {
    return this.repositorio.quitarZona(id);
  }
}
