import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { AvisoComponent } from '../../../compartido/aviso.component';
import { CabeceraPaginaComponent } from '../../../compartido/cabecera-pagina.component';
import { ConfirmacionComponent } from '../../../compartido/confirmacion.component';
import { DialogoEdicionComponent } from '../../../compartido/dialogo-edicion.component';
import { leerProblema } from '../../../nucleo/problema';
import { GeografiaServicio, type Ciudad, type Departamento } from '../geografia.servicio';
import { aQueCae, nombreDelDestino } from './destino';
import { TarifasServicio, type CuerpoDeTarifa, type Tarifa } from './tarifas.servicio';

const AYUDA =
  'Las tarifas son el rango de precio y los días que el bot dice al cotizar un envío. El bot usa la tarifa del destino más ' +
  'específico: la de la ciudad, si no la del departamento y si no la nacional. Un cambio rige desde el siguiente mensaje del cliente.';

const FORMATO_PESOS = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const FORMATO_KILOS = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });

type Alcance = 'nacional' | 'departamento' | 'ciudad';

/** Lo escrito se conserva como texto: el servidor decide si es válido (un `422` no borra nada). */
interface Formulario {
  alcance: Alcance;
  departamentoId: string;
  ciudadId: string;
  pesoMinG: string;
  pesoMaxG: string;
  rangoMinCop: string;
  rangoMaxCop: string;
  diasMin: string;
  diasMax: string;
  contraentrega: boolean;
}

const FORMULARIO_VACIO: Formulario = {
  alcance: 'nacional',
  departamentoId: '',
  ciudadId: '',
  pesoMinG: '',
  pesoMaxG: '',
  rangoMinCop: '',
  rangoMaxCop: '',
  diasMin: '',
  diasMax: '',
  contraentrega: false,
};

/** Lee el `detail` del `422` («campo: motivo; otro: motivo») como un motivo por campo. */
function motivosPorCampo(detalle: string | undefined): Record<string, string> {
  const motivos: Record<string, string> = {};
  for (const parte of (detalle ?? '').split('; ')) {
    const corte = parte.indexOf(': ');
    if (corte > 0) motivos[parte.slice(0, corte)] = parte.slice(corte + 2);
  }
  return motivos;
}

/** Un campo vacío no se manda: el servidor responde `422` con el campo que falta, en vez de asumir un cero. */
function opcional<C extends string>(campo: C, texto: string): { [K in C]?: number } {
  return (texto.trim() === '' ? {} : { [campo]: Number(texto) }) as { [K in C]?: number };
}

function kilos(gramos: number): string {
  return `${FORMATO_KILOS.format(gramos / 1000)} kg`;
}

/** SHL16: las tarifas de envío que el bot cotiza. Solo `admin`; el servidor rechaza igual lo que el cliente oculte (CAT26). */
@Component({
  selector: 'app-tarifas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TarifasServicio, GeografiaServicio],
  imports: [
    AvisoComponent,
    CabeceraPaginaComponent,
    ConfirmacionComponent,
    DialogoEdicionComponent,
    MatButton,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    MatSlideToggle,
  ],
  template: `
    <app-cabecera-pagina titulo="Tarifas" [ayuda]="ayuda">
      @if (motivo(); as texto) {
        <app-aviso tipo="error" [flotante]="true" [descartable]="true" (descartar)="motivo.set(null)">{{ texto }}</app-aviso>
      }
    </app-cabecera-pagina>

    @if (cargada() && !hayNacional()) {
      <app-aviso tipo="advertencia" data-aviso-nacional>
        No hay ninguna tarifa nacional: los destinos sin tarifa propia se cotizan como sin cobertura.
      </app-aviso>
    }

    <div class="barra">
      <button mat-flat-button type="button" class="nuevo" (click)="nueva()">
        <mat-icon fontIcon="add" aria-hidden="true" />Nueva tarifa
      </button>
    </div>

    @if (servicio.tarifas().length === 0) {
      <p class="vacio" data-vacio>Todavía no hay tarifas.</p>
    } @else {
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th scope="col">Destino</th>
              <th scope="col">Peso</th>
              <th scope="col" class="numero">Precio</th>
              <th scope="col">Días</th>
              <th scope="col">Contra entrega</th>
              <th scope="col"><span class="visualmente-oculto">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (tarifa of servicio.tarifas(); track tarifa.id) {
              <tr [attr.data-tarifa]="tarifa.id">
                <th scope="row" class="destino">{{ destino(tarifa) }}</th>
                <td>{{ peso(tarifa) }}</td>
                <td class="numero">{{ rango(tarifa) }}</td>
                <td>{{ dias(tarifa) }}</td>
                <td>{{ tarifa.contraentregaDisponible ? 'Sí' : 'No' }}</td>
                <td class="acciones">
                  <button mat-button type="button" data-accion="editar" (click)="editar(tarifa)">Editar</button>
                  <button mat-button type="button" data-accion="borrar" (click)="borrando.set(tarifa)">Borrar</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <app-dialogo-edicion [titulo]="existente() !== null ? 'Editar tarifa' : 'Nueva tarifa'" [(abierta)]="editando"
                         [hayCambios]="true" [alGuardar]="guardar" [mensajeDeError]="motivoDe">
      <mat-form-field appearance="outline">
        <mat-label>Alcance</mat-label>
        <mat-select data-campo="alcance" [value]="formulario().alcance" (selectionChange)="elegirAlcance($event.value)">
          <mat-option value="nacional">Nacional</mat-option>
          <mat-option value="departamento">Departamento</mat-option>
          <mat-option value="ciudad">Ciudad</mat-option>
        </mat-select>
        <mat-hint>Una tarifa nacional cubre todo destino sin tarifa más específica.</mat-hint>
      </mat-form-field>
      @if (formulario().alcance !== 'nacional') {
        <mat-form-field appearance="outline">
          <mat-label>Departamento</mat-label>
          <mat-select data-campo="departamento" [value]="formulario().departamentoId"
                      (selectionChange)="elegirDepartamento($event.value)">
            @for (departamento of departamentos(); track departamento.id) {
              <mat-option [value]="departamento.id">{{ departamento.nombre }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (errores()['departamentoId']; as texto) {
          <p class="error-campo" role="alert" data-error="departamentoId">{{ texto }}</p>
        }
      }
      @if (formulario().alcance === 'ciudad') {
        <mat-form-field appearance="outline">
          <mat-label>Ciudad</mat-label>
          <mat-select data-campo="ciudad" [value]="formulario().ciudadId" (selectionChange)="poner('ciudadId', $event.value)">
            @for (ciudad of ciudades(); track ciudad.id) {
              <mat-option [value]="ciudad.id">{{ ciudad.nombre }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (errores()['ciudadId']; as texto) {
          <p class="error-campo" role="alert" data-error="ciudadId">{{ texto }}</p>
        }
      }
      <div class="par">
        <mat-form-field appearance="outline">
          <mat-label>Peso mínimo (g)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="peso-min" [value]="formulario().pesoMinG"
                 (input)="poner('pesoMinG', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Peso máximo (g)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="peso-max" [value]="formulario().pesoMaxG"
                 (input)="poner('pesoMaxG', $any($event.target).value)" />
          <mat-hint>Vacío: sin tope.</mat-hint>
        </mat-form-field>
      </div>
      @if (errores()['pesoMinG']; as texto) {
        <p class="error-campo" role="alert" data-error="pesoMinG">{{ texto }}</p>
      }
      @if (errores()['pesoMaxG']; as texto) {
        <p class="error-campo" role="alert" data-error="pesoMaxG">{{ texto }}</p>
      }
      <div class="par">
        <mat-form-field appearance="outline">
          <mat-label>Precio mínimo (COP)</mat-label>
          <input matInput type="number" step="1" min="1" data-campo="rango-min" [value]="formulario().rangoMinCop"
                 (input)="poner('rangoMinCop', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Precio máximo (COP)</mat-label>
          <input matInput type="number" step="1" min="1" data-campo="rango-max" [value]="formulario().rangoMaxCop"
                 (input)="poner('rangoMaxCop', $any($event.target).value)" />
        </mat-form-field>
      </div>
      @if (errores()['rangoMinCop']; as texto) {
        <p class="error-campo" role="alert" data-error="rangoMinCop">{{ texto }}</p>
      }
      @if (errores()['rangoMaxCop']; as texto) {
        <p class="error-campo" role="alert" data-error="rangoMaxCop">{{ texto }}</p>
      }
      <div class="par">
        <mat-form-field appearance="outline">
          <mat-label>Días mínimos</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="dias-min" [value]="formulario().diasMin"
                 (input)="poner('diasMin', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Días máximos</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="dias-max" [value]="formulario().diasMax"
                 (input)="poner('diasMax', $any($event.target).value)" />
        </mat-form-field>
      </div>
      @if (errores()['diasMin']; as texto) {
        <p class="error-campo" role="alert" data-error="diasMin">{{ texto }}</p>
      }
      @if (errores()['diasMax']; as texto) {
        <p class="error-campo" role="alert" data-error="diasMax">{{ texto }}</p>
      }
      <mat-slide-toggle data-campo="contraentrega" [checked]="formulario().contraentrega"
                        (change)="poner('contraentrega', $event.checked)">Admite contra entrega</mat-slide-toggle>
    </app-dialogo-edicion>

    <app-confirmacion titulo="Borrar tarifa" [mensaje]="mensajeDeBorrado()" [abierta]="borrando() !== null"
                      (abiertaChange)="cerrarBorrado($event)" (confirmar)="borrar()" />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--luxe-espacio-m);
    }
    .barra {
      display: flex;
    }
    .nuevo {
      margin-inline-start: auto;
    }
    .vacio {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .tabla-contenedor {
      overflow-x: auto;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
    }
    .tabla th,
    .tabla td {
      padding: 0.5rem 0.75rem;
      text-align: start;
      vertical-align: middle;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    .tabla .numero {
      text-align: end;
    }
    .destino {
      font-weight: 500;
    }
    .acciones {
      white-space: nowrap;
      text-align: end;
    }
    .visualmente-oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .par {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 0.75rem;
    }
    .error-campo {
      margin: -0.5rem 0 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-error);
    }
  `,
})
export class TarifasComponent {
  protected readonly ayuda = AYUDA;
  protected readonly servicio = inject(TarifasServicio);
  private readonly geografia = inject(GeografiaServicio);

  protected readonly cargada = signal(false);
  protected readonly motivo = signal<string | null>(null);
  protected readonly departamentos = signal<readonly Departamento[]>([]);
  protected readonly ciudades = signal<readonly Ciudad[]>([]);

  protected readonly editando = signal(false);
  /** La tarifa abierta en la ventana; `null` al crear. */
  protected readonly existente = signal<Tarifa | null>(null);
  protected readonly formulario = signal<Formulario>(FORMULARIO_VACIO);
  protected readonly errores = signal<Readonly<Record<string, string>>>({});
  protected readonly borrando = signal<Tarifa | null>(null);

  constructor() {
    void this.recargar();
    void this.cargarDepartamentos();
  }

  protected hayNacional(): boolean {
    return this.servicio.tarifas().some((tarifa) => tarifa.departamento === null);
  }

  protected destino = nombreDelDestino;

  protected peso(tarifa: Tarifa): string {
    return tarifa.pesoMaxG === null
      ? `Desde ${kilos(tarifa.pesoMinG)}, sin tope`
      : `${kilos(tarifa.pesoMinG)} a ${kilos(tarifa.pesoMaxG)}`;
  }

  protected rango(tarifa: Tarifa): string {
    return `${FORMATO_PESOS.format(tarifa.rangoMinCop)} a ${FORMATO_PESOS.format(tarifa.rangoMaxCop)}`;
  }

  protected dias(tarifa: Tarifa): string {
    return tarifa.diasMin === tarifa.diasMax ? `${tarifa.diasMin} días` : `${tarifa.diasMin} a ${tarifa.diasMax} días`;
  }

  protected mensajeDeBorrado(): string {
    const tarifa = this.borrando();
    if (tarifa === null) return '';
    return `¿Borrar la tarifa de ${nombreDelDestino(tarifa)} (${this.peso(tarifa)})? ${aQueCae(this.servicio.tarifas(), tarifa)}`;
  }

  protected readonly motivoDe = (error: unknown): string => {
    const problema = leerProblema(error);
    if (problema.codigo === 'tarifa-invalida') return 'Revisa los campos marcados.';
    if (problema.codigo === 'tarifa-no-encontrada') return 'Esa tarifa ya no existe: se recargó la lista.';
    return problema.motivo ?? problema.titulo;
  };

  // --- Crear y editar (SHL8) ---

  protected nueva(): void {
    this.existente.set(null);
    this.formulario.set(FORMULARIO_VACIO);
    this.ciudades.set([]);
    this.errores.set({});
    this.editando.set(true);
  }

  protected async editar(tarifa: Tarifa): Promise<void> {
    this.existente.set(tarifa);
    this.errores.set({});
    this.formulario.set({
      alcance: tarifa.ciudad !== null ? 'ciudad' : tarifa.departamento !== null ? 'departamento' : 'nacional',
      departamentoId: tarifa.departamento?.id ?? '',
      ciudadId: tarifa.ciudad?.id ?? '',
      pesoMinG: String(tarifa.pesoMinG),
      pesoMaxG: tarifa.pesoMaxG === null ? '' : String(tarifa.pesoMaxG),
      rangoMinCop: String(tarifa.rangoMinCop),
      rangoMaxCop: String(tarifa.rangoMaxCop),
      diasMin: String(tarifa.diasMin),
      diasMax: String(tarifa.diasMax),
      contraentrega: tarifa.contraentregaDisponible,
    });
    this.ciudades.set([]);
    this.editando.set(true);
    if (tarifa.departamento !== null) await this.cargarCiudades(tarifa.departamento.id);
  }

  protected poner<C extends keyof Formulario>(campo: C, valor: Formulario[C]): void {
    this.formulario.update((actual) => ({ ...actual, [campo]: valor }));
  }

  protected elegirAlcance(alcance: Alcance): void {
    this.formulario.update((actual) => ({
      ...actual,
      alcance,
      departamentoId: alcance === 'nacional' ? '' : actual.departamentoId,
      ciudadId: alcance === 'ciudad' ? actual.ciudadId : '',
    }));
  }

  /** Al elegir departamento se piden sus ciudades y se descarta la ciudad elegida antes. */
  protected async elegirDepartamento(departamentoId: string): Promise<void> {
    this.formulario.update((actual) => ({ ...actual, departamentoId, ciudadId: '' }));
    this.ciudades.set([]);
    await this.cargarCiudades(departamentoId);
  }

  protected readonly guardar = async (): Promise<void> => {
    this.errores.set({});
    try {
      const abierta = this.existente();
      if (abierta === null) await this.servicio.crear(this.cuerpo());
      else await this.servicio.reemplazar(abierta.id, this.cuerpo());
    } catch (error) {
      const problema = leerProblema(error);
      if (problema.codigo === 'tarifa-invalida') this.errores.set(motivosPorCampo(problema.motivo));
      if (problema.codigo === 'tarifa-no-encontrada') await this.recargar();
      throw error;
    }
    await this.recargar();
  };

  // --- Borrar ---

  protected cerrarBorrado(abierta: boolean): void {
    if (!abierta) this.borrando.set(null);
  }

  protected async borrar(): Promise<void> {
    const tarifa = this.borrando();
    if (tarifa === null) return;
    try {
      await this.servicio.borrar(tarifa.id);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
    await this.recargar();
  }

  private cuerpo(): CuerpoDeTarifa {
    const f = this.formulario();
    return {
      ...(f.alcance === 'nacional' ? {} : { departamentoId: f.departamentoId }),
      ...(f.alcance === 'ciudad' ? { ciudadId: f.ciudadId } : {}),
      ...opcional('pesoMinG', f.pesoMinG),
      pesoMaxG: f.pesoMaxG.trim() === '' ? null : Number(f.pesoMaxG),
      ...opcional('rangoMinCop', f.rangoMinCop),
      ...opcional('rangoMaxCop', f.rangoMaxCop),
      ...opcional('diasMin', f.diasMin),
      ...opcional('diasMax', f.diasMax),
      contraentregaDisponible: f.contraentrega,
    };
  }

  private async cargarCiudades(departamentoId: string): Promise<void> {
    try {
      const ciudades = await this.geografia.ciudades(departamentoId);
      if (this.formulario().departamentoId === departamentoId) this.ciudades.set(ciudades);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }

  private async cargarDepartamentos(): Promise<void> {
    try {
      this.departamentos.set(await this.geografia.departamentos());
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }

  private async recargar(): Promise<void> {
    try {
      await this.servicio.cargar();
      this.cargada.set(true);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }
}
