import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { ConfirmacionComponent } from '../../../compartido/confirmacion.component';
import { leerProblema } from '../../../nucleo/problema';
import { ANGULOS, FotosServicio, type Angulo } from './fotos.servicio';
import type { FotoDeProducto } from './productos.servicio';

const ACEPTADAS = 'image/jpeg,image/png,image/webp';

/** Un archivo en cola o ya intentado: su estado se ve junto a la galería sin detener a los demás. */
interface Subida {
  readonly nombre: string;
  readonly estado: 'subiendo' | 'lista' | 'error';
  readonly motivo?: string;
}

const MOTIVOS_DE_SUBIDA: Readonly<Record<string, string>> = {
  'foto-invalida': 'no es una imagen válida (usa JPEG, PNG o WebP).',
  'limite-fotos': 'el producto ya tiene el máximo de 6 fotos.',
  'archivo-muy-grande': 'pesa más de 10 MB.',
};

/**
 * SHL14: las fotos de un producto existente, en orden, con su portada y su ángulo. Se suben varias a la vez
 * (arrastrando o eligiendo), una tras otra: el error de un archivo no frena a los demás. Reordenar, cambiar la
 * portada o el ángulo y borrar (con confirmación) son llamadas al servidor, que decide el resultado (CAT19, CAT20).
 */
@Component({
  selector: 'app-galeria-fotos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmacionComponent, MatButton, MatIcon, MatIconButton, MatMenu, MatMenuItem, MatMenuTrigger, MatProgressBar, MatTooltip],
  template: `
    <section class="galeria" aria-labelledby="titulo-fotos">
      <h3 id="titulo-fotos" class="titulo">Fotos ({{ fotos().length }})</h3>

      @if (fotos().length === 0) {
        <p class="vacio" data-sin-fotos>Este producto todavía no tiene fotos. Sube al menos una para poder activarlo.</p>
      }
      <ul class="fotos">
        @for (foto of fotos(); track foto.id; let i = $index; let ultima = $last) {
          <li class="foto" [attr.data-foto]="foto.id">
            <img [src]="foto.url" alt="" />
            @if (foto.esPortada) {
              <span class="insignia">Portada</span>
            }
            <div class="controles">
              <button mat-stroked-button type="button" class="angulo" data-accion="angulo" [matMenuTriggerFor]="menuAngulo"
                      [disabled]="ocupada()" aria-label="Ángulo de la foto">
                {{ etiquetaDe(foto.angulo) }}<mat-icon fontIcon="arrow_drop_down" aria-hidden="true" />
              </button>
              <mat-menu #menuAngulo="matMenu">
                <button mat-menu-item type="button" data-angulo="" (click)="elegirAngulo(foto, '')">Sin ángulo</button>
                @for (angulo of angulos; track angulo.valor) {
                  <button mat-menu-item type="button" [attr.data-angulo]="angulo.valor"
                          (click)="elegirAngulo(foto, angulo.valor)">{{ angulo.etiqueta }}</button>
                }
              </mat-menu>
              <div class="botones">
                <button mat-icon-button type="button" data-accion="mover-antes" aria-label="Mover antes" matTooltip="Mover antes"
                        [disabled]="i === 0 || ocupada()" (click)="mover(i, -1)">
                  <mat-icon fontIcon="arrow_back" aria-hidden="true" />
                </button>
                <button mat-icon-button type="button" data-accion="mover-despues" aria-label="Mover después"
                        matTooltip="Mover después" [disabled]="ultima || ocupada()" (click)="mover(i, 1)">
                  <mat-icon fontIcon="arrow_forward" aria-hidden="true" />
                </button>
                <button mat-icon-button type="button" data-accion="portada" aria-label="Marcar portada" matTooltip="Marcar portada"
                        [disabled]="foto.esPortada || ocupada()" (click)="marcarPortada(foto)">
                  <mat-icon fontIcon="star" aria-hidden="true" />
                </button>
                <button mat-icon-button type="button" data-accion="borrar" aria-label="Borrar foto" matTooltip="Borrar foto"
                        [disabled]="ocupada()" (click)="pedirBorrado(foto)">
                  <mat-icon fontIcon="delete" aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        }
      </ul>

      @if (motivo(); as texto) {
        <p class="error" role="alert" data-error-galeria>{{ texto }}</p>
      }

      <div class="zona" data-zona-subida [class.sobre]="arrastrando()" (dragover)="alArrastrar($event)"
           (dragleave)="arrastrando.set(false)" (drop)="alSoltar($event)">
        <mat-icon fontIcon="upload" aria-hidden="true" />
        <p class="zona-texto">Arrastra las fotos aquí o</p>
        <button mat-stroked-button type="button" data-accion="elegir" (click)="elegirArchivos()">Elegir fotos</button>
        <p class="zona-ayuda">JPEG, PNG o WebP de hasta 10 MB; máximo 6 fotos por producto.</p>
      </div>

      @if (subidas().length > 0) {
        <ul class="subidas" aria-live="polite">
          @for (subida of subidas(); track $index) {
            <li class="subida" [attr.data-subida]="subida.nombre" [class.con-error]="subida.estado === 'error'">
              <span class="nombre-archivo">{{ subida.nombre }}</span>
              @switch (subida.estado) {
                @case ('subiendo') {
                  <mat-progress-bar mode="indeterminate" aria-label="Subiendo" />
                  <span>Subiendo…</span>
                }
                @case ('lista') {
                  <span>Lista</span>
                }
                @case ('error') {
                  <span role="alert">no se subió: {{ subida.motivo }}</span>
                }
              }
            </li>
          }
        </ul>
      }
    </section>

    <app-confirmacion titulo="Borrar foto" mensaje="La foto se borra del producto y no se puede recuperar. ¿Borrarla?"
                      [abierta]="porBorrar() !== null" (abiertaChange)="alCambiarConfirmacion($event)"
                      (confirmar)="borrar()" />
  `,
  styles: `
    .galeria {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .titulo,
    .vacio,
    .zona-texto,
    .zona-ayuda,
    .error {
      margin: 0;
    }
    .titulo {
      font: var(--mat-sys-title-medium);
    }
    .vacio,
    .zona-ayuda {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
    .fotos,
    .subidas {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fotos {
      grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    }
    .foto {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.5rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.75rem;
    }
    .foto img {
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: 0.5rem;
    }
    .insignia {
      position: absolute;
      top: 1rem;
      left: 1rem;
      padding: 0.1rem 0.5rem;
      border-radius: 1rem;
      font: var(--mat-sys-label-small);
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .controles {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .angulo {
      width: 100%;
      padding: 0.35rem;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 0.5rem;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-body-medium);
    }
    .botones {
      display: flex;
      justify-content: space-between;
    }
    .zona {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
      padding: 1rem;
      border: 2px dashed var(--mat-sys-outline);
      border-radius: 0.75rem;
      text-align: center;
    }
    .zona.sobre {
      border-color: var(--mat-sys-primary);
      background: var(--mat-sys-surface-container);
    }
    .subida {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      font: var(--mat-sys-body-small);
    }
    .subida mat-progress-bar {
      flex: 1 1 6rem;
    }
    .nombre-archivo {
      font-weight: 500;
    }
    .con-error,
    .error {
      color: var(--mat-sys-error);
    }
  `,
})
export class GaleriaFotosComponent {
  private readonly servicio = inject(FotosServicio);

  readonly productoId = input.required<string>();
  /** Las fotos con las que se abre la ventana; después la galería lleva su propio estado. */
  readonly fotosIniciales = input<readonly FotoDeProducto[]>([]);
  /** Avisa que algo cambió en el servidor, para que la lista refresque su portada y su conteo. */
  readonly cambio = output<void>();

  protected readonly angulos = ANGULOS;
  protected readonly fotos = signal<readonly FotoDeProducto[]>([]);
  protected readonly subidas = signal<readonly Subida[]>([]);
  protected readonly motivo = signal<string | null>(null);
  protected readonly arrastrando = signal(false);
  protected readonly ocupada = signal(false);
  protected readonly porBorrar = signal<FotoDeProducto | null>(null);

  constructor() {
    effect(() => {
      const iniciales = this.fotosIniciales();
      untracked(() => this.fotos.set(iniciales));
    });
  }

  // --- Subida: arrastrar o elegir, una por una ---

  protected alArrastrar(evento: Event): void {
    evento.preventDefault();
    this.arrastrando.set(true);
  }

  protected alSoltar(evento: Event): void {
    evento.preventDefault();
    this.arrastrando.set(false);
    const archivos = (evento as DragEvent).dataTransfer?.files;
    if (archivos) void this.subir([...archivos]);
  }

  /** Abre el selector de archivos del sistema; la entrada no vive en la plantilla: solo sirve para elegir. */
  protected elegirArchivos(): void {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.multiple = true;
    entrada.accept = ACEPTADAS;
    entrada.addEventListener('change', () => void this.subir([...(entrada.files ?? [])]));
    entrada.click();
  }

  protected etiquetaDe(angulo: string | null): string {
    return ANGULOS.find((actual) => actual.valor === angulo)?.etiqueta ?? 'Sin ángulo';
  }

  private async subir(archivos: readonly File[]): Promise<void> {
    if (archivos.length === 0) return;
    this.motivo.set(null);
    const primera = this.subidas().length;
    this.subidas.update((actuales) => [...actuales, ...archivos.map((a): Subida => ({ nombre: a.name, estado: 'subiendo' }))]);
    for (const [i, archivo] of archivos.entries()) {
      try {
        const nueva = await this.servicio.subir(this.productoId(), archivo);
        this.fotos.update((actuales) => [...actuales, nueva]);
        this.marcarSubida(primera + i, { nombre: archivo.name, estado: 'lista' });
      } catch (error) {
        const problema = leerProblema(error);
        const motivo = MOTIVOS_DE_SUBIDA[problema.codigo] ?? problema.motivo ?? problema.titulo;
        this.marcarSubida(primera + i, { nombre: archivo.name, estado: 'error', motivo });
      }
    }
    this.cambio.emit();
  }

  private marcarSubida(posicion: number, subida: Subida): void {
    this.subidas.update((actuales) => actuales.map((actual, i) => (i === posicion ? subida : actual)));
  }

  // --- Portada, orden, ángulo y borrado ---

  protected marcarPortada(foto: FotoDeProducto): Promise<void> {
    return this.cambiar(() => this.servicio.marcarPortada(this.productoId(), foto.id));
  }

  protected elegirAngulo(foto: FotoDeProducto, valor: string): Promise<void> {
    return this.cambiar(() => this.servicio.cambiarAngulo(this.productoId(), foto.id, valor === '' ? null : (valor as Angulo)));
  }

  protected mover(posicion: number, paso: -1 | 1): Promise<void> {
    const ids = this.fotos().map((foto) => foto.id);
    const destino = posicion + paso;
    [ids[posicion], ids[destino]] = [ids[destino]!, ids[posicion]!];
    return this.cambiar(() => this.servicio.ordenar(this.productoId(), ids));
  }

  protected pedirBorrado(foto: FotoDeProducto): void {
    this.porBorrar.set(foto);
  }

  protected alCambiarConfirmacion(abierta: boolean): void {
    if (!abierta) this.porBorrar.set(null);
  }

  protected borrar(): Promise<void> {
    const foto = this.porBorrar();
    if (foto === null) return Promise.resolve();
    return this.cambiar(async () => {
      await this.servicio.borrar(this.productoId(), foto.id);
      return this.servicio.leer(this.productoId());
    });
  }

  /** Ejecuta un cambio y deja las fotos como las devolvió el servidor; si falla, conserva lo que había y dice por qué. */
  private async cambiar(operacion: () => Promise<readonly FotoDeProducto[]>): Promise<void> {
    this.motivo.set(null);
    this.ocupada.set(true);
    try {
      this.fotos.set(await operacion());
      this.cambio.emit();
    } catch (error) {
      const problema = leerProblema(error);
      this.motivo.set(
        problema.codigo === 'producto-sin-fotos'
          ? 'Un producto activo necesita al menos una foto: desactívalo antes de borrar la última.'
          : (problema.motivo ?? problema.titulo),
      );
    } finally {
      this.ocupada.set(false);
    }
  }
}
