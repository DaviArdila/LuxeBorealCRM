import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { AvisoComponent } from '../../../compartido/aviso.component';
import { CabeceraPaginaComponent } from '../../../compartido/cabecera-pagina.component';
import { ConfirmacionComponent } from '../../../compartido/confirmacion.component';
import { DialogoEdicionComponent } from '../../../compartido/dialogo-edicion.component';
import { leerProblema } from '../../../nucleo/problema';
import { GeografiaServicio, type Ciudad, type Departamento } from '../geografia.servicio';
import { CoberturaServicio, type Zona } from './cobertura.servicio';

const AYUDA =
  'Las zonas sin cobertura son los destinos a los que no se envía. Si una ciudad o un departamento está aquí, el bot dice ' +
  'que no hay cobertura aunque exista una tarifa. Un cambio rige desde el siguiente mensaje del cliente.';
const MOTIVO_MAXIMO = 120;

/** Lee el `detail` del `422` («campo: motivo; otro: motivo») como un motivo por campo. */
function motivosPorCampo(detalle: string | undefined): Record<string, string> {
  const motivos: Record<string, string> = {};
  for (const parte of (detalle ?? '').split('; ')) {
    const corte = parte.indexOf(': ');
    if (corte > 0) motivos[parte.slice(0, corte)] = parte.slice(corte + 2);
  }
  return motivos;
}

/** SHL17: los destinos sin cobertura. Solo `admin`; el servidor rechaza igual lo que el cliente oculte (CAT26). */
@Component({
  selector: 'app-cobertura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CoberturaServicio, GeografiaServicio],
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
  ],
  template: `
    <app-cabecera-pagina titulo="Cobertura" [ayuda]="ayuda">
      @if (motivo(); as texto) {
        <app-aviso tipo="error" [flotante]="true" [descartable]="true" (descartar)="motivo.set(null)">{{ texto }}</app-aviso>
      }
    </app-cabecera-pagina>

    <div class="barra">
      <button mat-flat-button type="button" class="nuevo" (click)="nueva()">
        <mat-icon fontIcon="add" aria-hidden="true" />Agregar zona
      </button>
    </div>

    @if (servicio.zonas().length === 0) {
      <p class="vacio" data-vacio>No hay zonas sin cobertura: se cotiza a todo destino con tarifa.</p>
    } @else {
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th scope="col">Zona</th>
              <th scope="col">Motivo</th>
              <th scope="col"><span class="visualmente-oculto">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (zona of servicio.zonas(); track zona.id) {
              <tr [attr.data-zona]="zona.id">
                <th scope="row" class="zona">{{ nombre(zona) }}</th>
                <td>{{ zona.motivo ?? '' }}</td>
                <td class="acciones">
                  <button mat-button type="button" data-accion="quitar" (click)="quitando.set(zona)">Quitar</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    <app-dialogo-edicion titulo="Agregar zona sin cobertura" [(abierta)]="editando" [hayCambios]="true"
                         [alGuardar]="guardar" [mensajeDeError]="motivoDe">
      <mat-form-field appearance="outline">
        <mat-label>Departamento</mat-label>
        <mat-select data-campo="departamento" [value]="departamentoId()" (selectionChange)="elegirDepartamento($event.value)">
          @for (departamento of departamentos(); track departamento.id) {
            <mat-option [value]="departamento.id">{{ departamento.nombre }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (errores()['departamentoId']; as texto) {
        <p class="error-campo" role="alert" data-error="departamentoId">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Ciudad (opcional)</mat-label>
        <mat-select data-campo="ciudad" [value]="ciudadId()" (selectionChange)="ciudadId.set($event.value)">
          <mat-option value="">Todo el departamento</mat-option>
          @for (ciudad of ciudades(); track ciudad.id) {
            <mat-option [value]="ciudad.id">{{ ciudad.nombre }}</mat-option>
          }
        </mat-select>
        <mat-hint>Sin ciudad se excluye el departamento entero.</mat-hint>
      </mat-form-field>
      @if (errores()['ciudadId']; as texto) {
        <p class="error-campo" role="alert" data-error="ciudadId">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Motivo (opcional)</mat-label>
        <input matInput data-campo="motivo" [attr.maxlength]="motivoMaximo" [value]="motivoEscrito()"
               (input)="motivoEscrito.set($any($event.target).value)" />
        <mat-hint>Solo lo ve el equipo; el bot no lo dice. Hasta {{ motivoMaximo }} caracteres.</mat-hint>
      </mat-form-field>
      @if (errores()['motivo']; as texto) {
        <p class="error-campo" role="alert" data-error="motivo">{{ texto }}</p>
      }
    </app-dialogo-edicion>

    <app-confirmacion titulo="Quitar zona" [mensaje]="mensajeDeQuitar()" [abierta]="quitando() !== null"
                      (abiertaChange)="cerrarQuitar($event)" (confirmar)="quitar()" />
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
    .zona {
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
    .error-campo {
      margin: -0.5rem 0 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-error);
    }
  `,
})
export class CoberturaComponent {
  protected readonly ayuda = AYUDA;
  protected readonly motivoMaximo = MOTIVO_MAXIMO;
  protected readonly servicio = inject(CoberturaServicio);
  private readonly geografia = inject(GeografiaServicio);

  protected readonly motivo = signal<string | null>(null);
  protected readonly departamentos = signal<readonly Departamento[]>([]);
  protected readonly ciudades = signal<readonly Ciudad[]>([]);

  protected readonly editando = signal(false);
  protected readonly departamentoId = signal('');
  protected readonly ciudadId = signal('');
  protected readonly motivoEscrito = signal('');
  protected readonly errores = signal<Readonly<Record<string, string>>>({});
  protected readonly quitando = signal<Zona | null>(null);

  constructor() {
    void this.recargar();
    void this.cargarDepartamentos();
  }

  protected nombre(zona: Zona): string {
    return zona.ciudad === null ? `${zona.departamento.nombre} (departamento entero)` : `${zona.departamento.nombre} / ${zona.ciudad.nombre}`;
  }

  protected mensajeDeQuitar(): string {
    const zona = this.quitando();
    if (zona === null) return '';
    return `¿Quitar ${this.nombre(zona)} de las zonas sin cobertura? Volverá a cotizarse con su tarifa.`;
  }

  protected readonly motivoDe = (error: unknown): string => {
    const problema = leerProblema(error);
    if (problema.codigo === 'zona-duplicada') return 'Esa zona ya está excluida: no hace falta agregarla otra vez.';
    if (problema.codigo === 'zona-invalida') return 'Revisa los campos marcados.';
    if (problema.codigo === 'zona-no-encontrada') return 'Esa zona ya no existe: se recargó la lista.';
    return problema.motivo ?? problema.titulo;
  };

  protected nueva(): void {
    this.departamentoId.set('');
    this.ciudadId.set('');
    this.motivoEscrito.set('');
    this.ciudades.set([]);
    this.errores.set({});
    this.editando.set(true);
  }

  /** Al elegir departamento se piden sus ciudades y se descarta la ciudad elegida antes. */
  protected async elegirDepartamento(departamentoId: string): Promise<void> {
    this.departamentoId.set(departamentoId);
    this.ciudadId.set('');
    this.ciudades.set([]);
    try {
      const ciudades = await this.geografia.ciudades(departamentoId);
      if (this.departamentoId() === departamentoId) this.ciudades.set(ciudades);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }

  protected readonly guardar = async (): Promise<void> => {
    this.errores.set({});
    try {
      const motivo = this.motivoEscrito().trim();
      await this.servicio.agregar({
        departamentoId: this.departamentoId(),
        ...(this.ciudadId() === '' ? {} : { ciudadId: this.ciudadId() }),
        ...(motivo === '' ? {} : { motivo }),
      });
    } catch (error) {
      const problema = leerProblema(error);
      if (problema.codigo === 'zona-invalida') this.errores.set(motivosPorCampo(problema.motivo));
      throw error;
    }
    await this.recargar();
  };

  protected cerrarQuitar(abierta: boolean): void {
    if (!abierta) this.quitando.set(null);
  }

  protected async quitar(): Promise<void> {
    const zona = this.quitando();
    if (zona === null) return;
    try {
      await this.servicio.quitar(zona.id);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
    await this.recargar();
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
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }
}
