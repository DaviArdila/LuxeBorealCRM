import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatPaginator, MatPaginatorIntl, type PageEvent } from '@angular/material/paginator';
import { MatOption, MatSelect } from '@angular/material/select';
import { AvisoComponent } from '../../../compartido/aviso.component';
import { CabeceraPaginaComponent } from '../../../compartido/cabecera-pagina.component';
import { DialogoEdicionComponent } from '../../../compartido/dialogo-edicion.component';
import { GaleriaFotosComponent } from './galeria-fotos.component';
import { leerProblema } from '../../../nucleo/problema';
import { SesionServicio } from '../../../nucleo/sesion.servicio';
import {
  ProductosServicio,
  TAMANO_DE_PAGINA,
  type CambiosDeProducto,
  type DatosNuevoProducto,
  type FiltrosDeProductos,
  type ProductoConFotos,
  type ResumenDeProducto,
} from './productos.servicio';

const RETARDO_BUSQUEDA_MS = 300;
const AYUDA =
  'Aquí se administran los productos que el bot ofrece. Un producto nuevo queda inactivo: para activarlo necesita al menos una foto. ' +
  'El bot solo ve los productos activos.';
const AVISO_IMPORTADOR = 'Desde ahora los productos se administran aquí; no corras `catalogo:importar`.';

/** Textos del paginador en español: el de Material viene en inglés. */
function paginadorEnEspanol(): MatPaginatorIntl {
  const intl = new MatPaginatorIntl();
  intl.itemsPerPageLabel = 'Productos por página';
  intl.nextPageLabel = 'Página siguiente';
  intl.previousPageLabel = 'Página anterior';
  intl.firstPageLabel = 'Primera página';
  intl.lastPageLabel = 'Última página';
  intl.getRangeLabel = (pagina, tamano, total) => {
    if (total === 0) return '0 de 0';
    const desde = pagina * tamano + 1;
    return `${desde} – ${Math.min(desde + tamano - 1, total)} de ${total}`;
  };
  return intl;
}

const FORMATO_PESOS = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

/** Lo escrito se conserva como texto: el servidor decide si es válido (un `422` no borra nada). */
interface Formulario {
  sku: string;
  nombre: string;
  descripcionCorta: string;
  descripcionLarga: string;
  precio: string;
  peso: string;
  largo: string;
  ancho: string;
  alto: string;
}

const FORMULARIO_VACIO: Formulario = {
  sku: '',
  nombre: '',
  descripcionCorta: '',
  descripcionLarga: '',
  precio: '',
  peso: '',
  largo: '',
  ancho: '',
  alto: '',
};

type CampoDelFormulario = keyof Formulario;

/** Medida opcional: vacío es «sin dato». */
function medida(texto: string): number | null {
  return texto.trim() === '' ? null : Number(texto);
}

/** Lee el `detail` del `422` («campo: motivo; otro: motivo») como un motivo por campo. */
function motivosPorCampo(detalle: string | undefined): Record<string, string> {
  const motivos: Record<string, string> = {};
  for (const parte of (detalle ?? '').split('; ')) {
    const corte = parte.indexOf(': ');
    if (corte > 0) motivos[parte.slice(0, corte)] = parte.slice(corte + 2);
  }
  return motivos;
}

/**
 * SHL13: la lista de productos del catálogo con buscador, filtro de estado y paginación. El admin crea, edita y
 * activa o desactiva; el asesor solo mira. El servidor rechaza igual lo que el cliente oculte (CAT21).
 */
@Component({
  selector: 'app-productos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ProductosServicio, { provide: MatPaginatorIntl, useFactory: paginadorEnEspanol }],
  imports: [
    AvisoComponent,
    CabeceraPaginaComponent,
    DialogoEdicionComponent,
    GaleriaFotosComponent,
    MatButton,
    MatFormField,
    MatHint,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatPaginator,
    MatSelect,
  ],
  template: `
    <app-cabecera-pagina titulo="Productos" [ayuda]="ayuda">
      @if (motivo(); as texto) {
        <app-aviso tipo="error" [flotante]="true" [descartable]="true" (descartar)="motivo.set(null)">{{ texto }}</app-aviso>
      }
    </app-cabecera-pagina>

    @if (esAdmin()) {
      <app-aviso tipo="advertencia" data-aviso-importador>{{ avisoImportador }}</app-aviso>
    }

    <div class="barra luxe-filtros">
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="buscador">
        <mat-label>Buscar</mat-label>
        <input matInput type="search" data-campo="buscar" [value]="busqueda()"
               (input)="alBuscar($any($event.target).value)" />
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Estado</mat-label>
        <mat-select [value]="estadoFiltro()" (selectionChange)="filtrarPorEstado($event.value)">
          <mat-option value="">Todos</mat-option>
          <mat-option value="true">Activos</mat-option>
          <mat-option value="false">Inactivos</mat-option>
        </mat-select>
      </mat-form-field>
      @if (esAdmin()) {
        <button mat-flat-button type="button" class="nuevo" (click)="nuevo()">
          <mat-icon fontIcon="add" aria-hidden="true" />Nuevo producto
        </button>
      }
    </div>

    @if (servicio.productos().length === 0) {
      <p class="vacio" data-vacio>
        @if (busqueda() !== '' || estadoFiltro() !== '') {
          Ningún producto coincide con la búsqueda.
        } @else {
          Todavía no hay productos.
        }
      </p>
    } @else {
      <div class="tabla-contenedor">
        <table class="tabla">
          <thead>
            <tr>
              <th scope="col"><span class="visualmente-oculto">Portada</span></th>
              <th scope="col">Nombre</th>
              <th scope="col">SKU</th>
              <th scope="col" class="numero">Precio</th>
              <th scope="col" class="numero">Fotos</th>
              <th scope="col">Estado</th>
              @if (esAdmin()) {
                <th scope="col"><span class="visualmente-oculto">Acciones</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (producto of servicio.productos(); track producto.id) {
              <tr [attr.data-producto]="producto.id">
                <td>
                  @if (producto.urlPortada; as url) {
                    <img class="portada" [src]="url" alt="" />
                  } @else {
                    <span class="portada sin-foto"><mat-icon fontIcon="image" aria-hidden="true" /></span>
                  }
                </td>
                <th scope="row" class="nombre">{{ producto.nombre }}</th>
                <td>{{ producto.sku }}</td>
                <td class="numero">{{ precio(producto.precioCop) }}</td>
                <td class="numero">{{ producto.totalFotos }}</td>
                <td>{{ producto.activo ? 'Activo' : 'Inactivo' }}</td>
                @if (esAdmin()) {
                  <td class="acciones">
                    <button mat-button type="button" data-accion="editar" (click)="editar(producto)">Editar</button>
                    <button mat-button type="button" [attr.data-accion]="producto.activo ? 'desactivar' : 'activar'"
                            (click)="cambiarEstado(producto)">{{ producto.activo ? 'Desactivar' : 'Activar' }}</button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
    <mat-paginator [length]="servicio.total()" [pageSize]="tamano" [pageIndex]="pagina() - 1" [hidePageSize]="true"
                   (page)="cambiarPagina($event)" />

    <app-dialogo-edicion [titulo]="existente() !== null ? 'Editar producto' : 'Nuevo producto'" [(abierta)]="editando"
                         [hayCambios]="true" [alGuardar]="guardar" [mensajeDeError]="motivoDe">
      @if (conflicto()) {
        <div class="conflicto" data-conflicto>
          <button mat-stroked-button type="button" (click)="recargar()">
            <mat-icon fontIcon="refresh" aria-hidden="true" />Recargar producto
          </button>
        </div>
      }
      @if (recargado()) {
        <p class="recargado" data-recargado>Se cargó la versión más reciente: revisa y guarda de nuevo.</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>SKU</mat-label>
        <input matInput data-campo="sku" [value]="formulario().sku" [disabled]="existente() !== null"
               (input)="poner('sku', $any($event.target).value)" />
        <mat-hint>Empieza por SKU- y no se puede cambiar después.</mat-hint>
      </mat-form-field>
      @if (errores()['sku']; as texto) {
        <p class="error-campo" role="alert" data-error="sku">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Nombre</mat-label>
        <input matInput data-campo="nombre" maxlength="24" [value]="formulario().nombre"
               (input)="poner('nombre', $any($event.target).value)" />
        <mat-hint>Hasta 24 caracteres.</mat-hint>
      </mat-form-field>
      @if (errores()['nombre']; as texto) {
        <p class="error-campo" role="alert" data-error="nombre">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Descripción corta</mat-label>
        <input matInput data-campo="descripcion-corta" maxlength="72" [value]="formulario().descripcionCorta"
               (input)="poner('descripcionCorta', $any($event.target).value)" />
        <mat-hint>Hasta 72 caracteres.</mat-hint>
      </mat-form-field>
      @if (errores()['descripcionCorta']; as texto) {
        <p class="error-campo" role="alert" data-error="descripcionCorta">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Descripción larga</mat-label>
        <textarea matInput rows="4" data-campo="descripcion-larga" [value]="formulario().descripcionLarga"
                  (input)="poner('descripcionLarga', $any($event.target).value)"></textarea>
      </mat-form-field>
      @if (errores()['descripcionLarga']; as texto) {
        <p class="error-campo" role="alert" data-error="descripcionLarga">{{ texto }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>Precio (COP)</mat-label>
        <input matInput type="number" step="1" min="1" data-campo="precio" [value]="formulario().precio"
               (input)="poner('precio', $any($event.target).value)" />
        <mat-hint>Entero en pesos colombianos.</mat-hint>
      </mat-form-field>
      @if (errores()['precioCop']; as texto) {
        <p class="error-campo" role="alert" data-error="precioCop">{{ texto }}</p>
      }
      <div class="medidas">
        <mat-form-field appearance="outline">
          <mat-label>Peso (g)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="peso" [value]="formulario().peso"
                 (input)="poner('peso', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Largo (mm)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="largo" [value]="formulario().largo"
                 (input)="poner('largo', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Ancho (mm)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="ancho" [value]="formulario().ancho"
                 (input)="poner('ancho', $any($event.target).value)" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Alto (mm)</mat-label>
          <input matInput type="number" step="1" min="0" data-campo="alto" [value]="formulario().alto"
                 (input)="poner('alto', $any($event.target).value)" />
        </mat-form-field>
      </div>
      @for (campo of camposDeMedida; track campo) {
        @if (errores()[campo]; as texto) {
          <p class="error-campo" role="alert" [attr.data-error]="campo">{{ texto }}</p>
        }
      }
      @if (existente(); as abierto) {
        <app-galeria-fotos [productoId]="abierto.id" [fotosIniciales]="abierto.fotos" (cambio)="recargarLista()" />
      }
    </app-dialogo-edicion>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--luxe-espacio-m);
    }
    .barra {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--luxe-espacio-s, 0.5rem);
    }
    .buscador {
      flex: 1 1 14rem;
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
    .nombre {
      font-weight: 500;
    }
    .acciones {
      white-space: nowrap;
      text-align: end;
    }
    .portada {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 3rem;
      height: 3rem;
      border-radius: 0.5rem;
      object-fit: cover;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface-variant);
    }
    .visualmente-oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .medidas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
      gap: 0.75rem;
    }
    .error-campo {
      margin: -0.5rem 0 0;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-error);
    }
    .recargado {
      margin: 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class ProductosComponent {
  protected readonly ayuda = AYUDA;
  protected readonly avisoImportador = AVISO_IMPORTADOR;
  protected readonly tamano = TAMANO_DE_PAGINA;
  protected readonly camposDeMedida = ['pesoGramos', 'largoMm', 'anchoMm', 'altoMm'] as const;
  protected readonly servicio = inject(ProductosServicio);
  private readonly sesion = inject(SesionServicio);
  protected readonly esAdmin = computed(() => this.sesion.usuario()?.rol === 'admin');

  protected readonly motivo = signal<string | null>(null);
  protected readonly busqueda = signal('');
  protected readonly estadoFiltro = signal<FiltrosDeProductos['activo']>('');
  protected readonly pagina = signal(1);

  protected readonly editando = signal(false);
  /** El producto abierto en la ventana; `null` al crear. */
  protected readonly existente = signal<ProductoConFotos | null>(null);
  protected readonly formulario = signal<Formulario>(FORMULARIO_VACIO);
  protected readonly errores = signal<Readonly<Record<string, string>>>({});
  protected readonly conflicto = signal(false);
  protected readonly recargado = signal(false);

  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
    void this.recargarLista();
  }

  protected precio(pesos: number): string {
    return FORMATO_PESOS.format(pesos);
  }

  protected readonly motivoDe = (error: unknown): string => {
    const problema = leerProblema(error);
    if (problema.codigo === 'producto-modificado') return 'Otra persona cambió este producto mientras lo editabas. Recarga para ver sus cambios.';
    if (problema.codigo === 'sku-duplicado') return 'Ya existe un producto con ese SKU.';
    if (problema.codigo === 'producto-invalido') return 'Revisa los campos marcados.';
    return problema.motivo ?? problema.titulo;
  };

  // --- Lista, buscador y filtros: el servidor busca y filtra (CAT22) ---

  protected alBuscar(valor: string): void {
    this.busqueda.set(valor);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.pagina.set(1);
      void this.recargarLista();
    }, RETARDO_BUSQUEDA_MS);
  }

  protected filtrarPorEstado(valor: FiltrosDeProductos['activo']): void {
    this.estadoFiltro.set(valor);
    this.pagina.set(1);
    void this.recargarLista();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.recargarLista();
  }

  // --- Crear y editar (SHL8) ---

  protected nuevo(): void {
    this.existente.set(null);
    this.formulario.set(FORMULARIO_VACIO);
    this.limpiarAvisos();
    this.editando.set(true);
  }

  protected async editar(producto: ResumenDeProducto): Promise<void> {
    try {
      this.ponerProducto(await this.servicio.obtener(producto.id));
      this.limpiarAvisos();
      this.editando.set(true);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }

  protected poner(campo: CampoDelFormulario, valor: string): void {
    this.formulario.update((actual) => ({ ...actual, [campo]: valor }));
  }

  /** Vuelve a leer el producto abierto y descarta lo escrito: es la salida de un `409 producto-modificado`. */
  protected async recargar(): Promise<void> {
    const abierto = this.existente();
    if (abierto === null) return;
    try {
      this.ponerProducto(await this.servicio.obtener(abierto.id));
      this.errores.set({});
      this.conflicto.set(false);
      this.recargado.set(true);
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }

  protected readonly guardar = async (): Promise<void> => {
    this.errores.set({});
    this.conflicto.set(false);
    this.recargado.set(false);
    try {
      const abierto = this.existente();
      if (abierto === null) await this.servicio.crear(this.datosNuevos());
      else await this.servicio.editar(abierto.id, this.cambios(abierto));
    } catch (error) {
      const problema = leerProblema(error);
      if (problema.codigo === 'producto-invalido') this.errores.set(motivosPorCampo(problema.motivo));
      if (problema.codigo === 'sku-duplicado') this.errores.set({ sku: 'Ya existe un producto con ese SKU.' });
      this.conflicto.set(problema.codigo === 'producto-modificado');
      throw error;
    }
    await this.recargarLista();
  };

  // --- Activar y desactivar desde la lista ---

  protected async cambiarEstado(producto: ResumenDeProducto): Promise<void> {
    try {
      await this.servicio.editar(producto.id, { activo: !producto.activo, actualizado: producto.actualizado });
      await this.recargarLista();
    } catch (error) {
      const problema = leerProblema(error);
      if (problema.codigo === 'producto-sin-fotos') {
        this.motivo.set(
          producto.activo
            ? 'No se puede desactivar este producto.'
            : 'No se puede activar un producto sin fotos: primero hay que subir una foto.',
        );
      } else if (problema.codigo === 'producto-modificado') {
        this.motivo.set('Otra persona cambió este producto. Se recargó la lista: revisa y vuelve a intentarlo.');
        await this.recargarLista();
      } else {
        this.motivo.set(this.motivoDe(error));
      }
    }
  }

  private ponerProducto(producto: ProductoConFotos): void {
    this.existente.set(producto);
    this.formulario.set({
      sku: producto.sku,
      nombre: producto.nombre,
      descripcionCorta: producto.descripcionCorta,
      descripcionLarga: producto.descripcionLarga,
      precio: String(producto.precioCop),
      peso: producto.pesoGramos === null ? '' : String(producto.pesoGramos),
      largo: producto.largoMm === null ? '' : String(producto.largoMm),
      ancho: producto.anchoMm === null ? '' : String(producto.anchoMm),
      alto: producto.altoMm === null ? '' : String(producto.altoMm),
    });
  }

  private limpiarAvisos(): void {
    this.errores.set({});
    this.conflicto.set(false);
    this.recargado.set(false);
  }

  private datosNuevos(): DatosNuevoProducto {
    const f = this.formulario();
    return {
      sku: f.sku,
      nombre: f.nombre,
      descripcionCorta: f.descripcionCorta,
      descripcionLarga: f.descripcionLarga,
      precioCop: Number(f.precio),
      ...(f.peso.trim() === '' ? {} : { pesoGramos: Number(f.peso) }),
      ...(f.largo.trim() === '' ? {} : { largoMm: Number(f.largo) }),
      ...(f.ancho.trim() === '' ? {} : { anchoMm: Number(f.ancho) }),
      ...(f.alto.trim() === '' ? {} : { altoMm: Number(f.alto) }),
    };
  }

  private cambios(abierto: ProductoConFotos): CambiosDeProducto {
    const f = this.formulario();
    return {
      actualizado: abierto.actualizado,
      nombre: f.nombre,
      descripcionCorta: f.descripcionCorta,
      descripcionLarga: f.descripcionLarga,
      precioCop: Number(f.precio),
      pesoGramos: medida(f.peso),
      largoMm: medida(f.largo),
      anchoMm: medida(f.ancho),
      altoMm: medida(f.alto),
    };
  }

  protected async recargarLista(): Promise<void> {
    try {
      await this.servicio.cargar({ buscar: this.busqueda(), activo: this.estadoFiltro(), pagina: this.pagina() });
    } catch (error) {
      this.motivo.set(this.motivoDe(error));
    }
  }
}
