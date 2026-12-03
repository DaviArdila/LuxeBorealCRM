import { Inject, Injectable } from '@nestjs/common';
import { REPOSITORIO_GEOGRAFIA, type RepositorioGeografia } from '../../geografia/index.js';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import type { TarifaAdmin } from '../dominio/tarifa-admin.js';
import { validarTarifa, type DatosTarifa, type ErrorTarifa } from '../dominio/validar-tarifa.js';
import { REPOSITORIO_ENVIO_ADMIN, type RepositorioEnvioAdmin, type ValidadorTarifa } from '../puertos/repositorio-envio-admin.js';

export type ResultadoTarifa =
  | { readonly ok: true; readonly tarifa: TarifaAdmin }
  | { readonly ok: false; readonly razon: 'inexistente' }
  | { readonly ok: false; readonly razon: 'invalida'; readonly errores: readonly ErrorTarifa[] };

/**
 * Lista, crea, reemplaza y borra las tarifas de envío (CAT24). Comprueba la geografía con `REPOSITORIO_GEOGRAFIA` y deja la
 * regla de la tarifa y de sus franjas a `validarTarifa` (CAT23), que el repositorio corre dentro de la transacción con el
 * cerrojo del destino (D2). No hay caché que invalidar: `CotizarEnvio` lee la base en cada llamada (D3), así que el cambio
 * rige en la siguiente cotización. La interfaz traduce `invalida` a `422 tarifa-invalida` e `inexistente` a
 * `404 tarifa-no-encontrada`. Nunca escribe textos en logs (R14).
 */
@Injectable()
export class AdministrarTarifas {
  constructor(
    @Inject(REPOSITORIO_ENVIO_ADMIN) private readonly repositorio: RepositorioEnvioAdmin,
    @Inject(REPOSITORIO_GEOGRAFIA) private readonly geografia: RepositorioGeografia,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  listar(): Promise<readonly TarifaAdmin[]> {
    return this.repositorio.listarTarifas();
  }

  async crear(datos: DatosTarifa): Promise<ResultadoTarifa> {
    return this.repositorio.crearTarifa(datos, await this.validador(datos), this.clock.ahora());
  }

  async reemplazar(id: string, datos: DatosTarifa): Promise<ResultadoTarifa> {
    return this.repositorio.reemplazarTarifa(id, datos, await this.validador(datos), this.clock.ahora());
  }

  borrar(id: string): Promise<boolean> {
    return this.repositorio.borrarTarifa(id);
  }

  private async validador(datos: DatosTarifa): Promise<ValidadorTarifa> {
    const lugar = await this.verificarLugar(datos);
    return (franjas) => {
      const resultado = validarTarifa(datos, franjas, lugar);
      return resultado.valido ? [] : resultado.errores;
    };
  }

  private async verificarLugar(datos: DatosTarifa) {
    if (datos.departamentoId === null) return { departamentoExiste: true, ciudadEsDelDepartamento: true };
    const departamentos = await this.geografia.listarDepartamentos();
    const departamentoExiste = departamentos.some((departamento) => departamento.id === datos.departamentoId);
    if (!departamentoExiste || datos.ciudadId === null) return { departamentoExiste, ciudadEsDelDepartamento: true };
    const ciudades = await this.geografia.listarCiudadesDe(datos.departamentoId);
    return { departamentoExiste, ciudadEsDelDepartamento: ciudades.some((ciudad) => ciudad.id === datos.ciudadId) };
  }
}
