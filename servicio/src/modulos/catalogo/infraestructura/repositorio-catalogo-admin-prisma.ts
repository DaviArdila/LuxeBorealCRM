import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../plataforma/prisma/index.js';
import { MAX_FOTOS_PRODUCTO, type FotoAdmin } from '../dominio/foto-admin.js';
import { normalizarTexto } from '../../../compartido/texto/index.js';
import type { ConsultaProductosAdmin, ProductoAdmin, ProductoListado } from '../dominio/producto-admin.js';
import type { ProductoNormalizado } from '../dominio/validar-producto.js';
import type { DatosProductoEditable, RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';

const CODIGO_UNICO_VIOLADO = 'P2002';
const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Duck-typing del código de Prisma (como el repositorio de administración del asistente): no necesita el namespace generado. */
function esErrorDePrisma(error: unknown, codigo: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { readonly code?: unknown }).code === codigo;
}

const CON_TOTAL_FOTOS = { _count: { select: { fotos: true } } } as const;

interface FilaProducto {
  readonly id: string;
  readonly sku: string;
  readonly nombre: string;
  readonly descripcionCorta: string;
  readonly descripcionLarga: string;
  readonly precioCop: number;
  readonly activo: boolean;
  readonly pesoGramos: number | null;
  readonly largoMm: number | null;
  readonly anchoMm: number | null;
  readonly altoMm: number | null;
  readonly creado: Date;
  readonly actualizado: Date;
  readonly _count: { readonly fotos: number };
}

function aProductoAdmin(fila: FilaProducto): ProductoAdmin {
  return {
    id: fila.id,
    sku: fila.sku,
    nombre: fila.nombre,
    descripcionCorta: fila.descripcionCorta,
    descripcionLarga: fila.descripcionLarga,
    precioCop: fila.precioCop,
    activo: fila.activo,
    pesoGramos: fila.pesoGramos,
    largoMm: fila.largoMm,
    anchoMm: fila.anchoMm,
    altoMm: fila.altoMm,
    totalFotos: fila._count.fotos,
    creado: fila.creado,
    actualizado: fila.actualizado,
  };
}

/**
 * Adaptador Prisma de {@link RepositorioCatalogoAdmin} sobre `producto` (CAT16, CAT17). La unicidad del SKU la impone la
 * base: un `P2002` es un `sku-duplicado` limpio, también entre dos creaciones simultáneas. Toda escritura pone `actualizado`
 * con la fecha recibida (D3). Nunca escribe un texto en logs (R14).
 */
@Injectable()
export class RepositorioCatalogoAdminPrisma implements RepositorioCatalogoAdmin {
  constructor(private readonly prisma: PrismaService) {}

  async crearProducto(datos: ProductoNormalizado, ahora: Date): Promise<ProductoAdmin | 'sku-duplicado'> {
    try {
      const fila = await this.prisma.producto.create({
        data: { ...datos, activo: false, creado: ahora, actualizado: ahora },
        include: CON_TOTAL_FOTOS,
      });
      return aProductoAdmin(fila);
    } catch (error) {
      if (esErrorDePrisma(error, CODIGO_UNICO_VIOLADO)) return 'sku-duplicado';
      throw error;
    }
  }

  async obtenerProducto(id: string): Promise<ProductoAdmin | null> {
    if (!PATRON_UUID.test(id)) return null;
    const fila = await this.prisma.producto.findUnique({ where: { id }, include: CON_TOTAL_FOTOS });
    return fila === null ? null : aProductoAdmin(fila);
  }

  async listarProductos(consulta: ConsultaProductosAdmin): Promise<{ readonly productos: readonly ProductoListado[]; readonly total: number }> {
    const buscado = normalizarTexto(consulta.buscar ?? '');
    // Sin la extensión `unaccent`: las tildes se quitan con `translate`, igual que la migración del estilo (D4 de la 11b).
    const ids =
      buscado === ''
        ? undefined
        : (
            await this.prisma.$queryRaw<readonly { readonly id: string }[]>`
              SELECT id FROM producto
              WHERE strpos(lower(translate(nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')), ${buscado}) > 0
                 OR strpos(lower(sku), ${buscado}) > 0`
          ).map((fila) => fila.id);
    const where = { ...(consulta.activo === undefined ? {} : { activo: consulta.activo }), ...(ids === undefined ? {} : { id: { in: [...ids] } }) };
    const [total, filas] = await Promise.all([
      this.prisma.producto.count({ where }),
      this.prisma.producto.findMany({
        where,
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        skip: (consulta.pagina - 1) * consulta.tamano,
        take: consulta.tamano,
        select: {
          id: true,
          sku: true,
          nombre: true,
          precioCop: true,
          activo: true,
          actualizado: true,
          _count: { select: { fotos: true } },
          fotos: { orderBy: [{ esPortada: 'desc' }, { orden: 'asc' }], take: 1, select: { claveArchivo: true } },
        },
      }),
    ]);
    const productos = filas.map((fila) => ({
      id: fila.id,
      sku: fila.sku,
      nombre: fila.nombre,
      precioCop: fila.precioCop,
      activo: fila.activo,
      totalFotos: fila._count.fotos,
      claveFotoPortada: fila.fotos[0]?.claveArchivo ?? null,
      actualizado: fila.actualizado,
    }));
    return { productos, total };
  }

  async editarProducto(
    id: string,
    datos: DatosProductoEditable,
    actualizadoLeido: Date,
    ahora: Date,
  ): Promise<ProductoAdmin | 'inexistente' | 'modificado' | 'sin-fotos'> {
    if (!PATRON_UUID.test(id)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      const actual = await tx.producto.findUnique({ where: { id }, select: { activo: true, _count: { select: { fotos: true } } } });
      if (actual === null) return 'inexistente';
      if (datos.activo && !actual.activo && actual._count.fotos === 0) {
        // La versión vieja gana la prioridad: quien leyó un estado desactualizado ve «modificado», no «sin fotos».
        const vigente = await tx.producto.count({ where: { id, actualizado: actualizadoLeido } });
        return vigente === 0 ? 'modificado' : 'sin-fotos';
      }
      const { count } = await tx.producto.updateMany({ where: { id, actualizado: actualizadoLeido }, data: { ...datos, actualizado: ahora } });
      if (count === 0) return 'modificado';
      const fila = await tx.producto.findUniqueOrThrow({ where: { id }, include: CON_TOTAL_FOTOS });
      return aProductoAdmin(fila);
    });
  }

  async listarFotos(productoId: string): Promise<readonly FotoAdmin[]> {
    if (!PATRON_UUID.test(productoId)) return [];
    return this.prisma.foto.findMany({ where: { productoId }, orderBy: [{ orden: 'asc' }, { id: 'asc' }], select: SELECCION_FOTO });
  }

  async agregarFoto(
    productoId: string,
    foto: { readonly id: string; readonly claveArchivo: string; readonly angulo: string | null },
    ahora: Date,
  ): Promise<FotoAdmin | 'inexistente' | 'limite-fotos'> {
    if (!PATRON_UUID.test(productoId)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      if (!(await bloquearProducto(tx, productoId))) return 'inexistente';
      const { _count, _max } = await tx.foto.aggregate({ where: { productoId }, _count: { _all: true }, _max: { orden: true } });
      if (_count._all >= MAX_FOTOS_PRODUCTO) return 'limite-fotos';
      return tx.foto.create({
        data: {
          id: foto.id,
          productoId,
          orden: (_max.orden ?? 0) + 1,
          claveArchivo: foto.claveArchivo,
          esPortada: _count._all === 0,
          angulo: foto.angulo,
          creado: ahora,
          actualizado: ahora,
        },
        select: SELECCION_FOTO,
      });
    });
  }

  async cambiarAngulo(productoId: string, fotoId: string, angulo: string | null, ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente'> {
    if (!PATRON_UUID.test(productoId) || !PATRON_UUID.test(fotoId)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.foto.updateMany({ where: { id: fotoId, productoId }, data: { angulo, actualizado: ahora } });
      return count === 0 ? 'inexistente' : fotosDe(tx, productoId);
    });
  }

  async marcarPortada(productoId: string, fotoId: string, ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente'> {
    if (!PATRON_UUID.test(productoId) || !PATRON_UUID.test(fotoId)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      if (!(await bloquearProducto(tx, productoId))) return 'inexistente';
      if ((await tx.foto.count({ where: { id: fotoId, productoId } })) === 0) return 'inexistente';
      await tx.foto.updateMany({ where: { productoId, esPortada: true, id: { not: fotoId } }, data: { esPortada: false, actualizado: ahora } });
      await tx.foto.updateMany({ where: { id: fotoId, productoId, esPortada: false }, data: { esPortada: true, actualizado: ahora } });
      return fotosDe(tx, productoId);
    });
  }

  async guardarOrden(productoId: string, ids: readonly string[], ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente' | 'orden-invalido'> {
    if (!PATRON_UUID.test(productoId)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      if (!(await bloquearProducto(tx, productoId))) return 'inexistente';
      const actuales = await tx.foto.findMany({ where: { productoId }, select: { id: true } });
      const esperados = new Set(actuales.map((foto) => foto.id));
      if (ids.length !== esperados.size || new Set(ids).size !== ids.length || !ids.every((id) => esperados.has(id))) return 'orden-invalido';
      for (const [indice, id] of ids.entries()) {
        await tx.foto.update({ where: { id }, data: { orden: indice + 1, actualizado: ahora } });
      }
      return fotosDe(tx, productoId);
    });
  }

  async borrarFoto(productoId: string, fotoId: string, ahora: Date): Promise<{ readonly claveArchivo: string } | 'inexistente' | 'sin-fotos'> {
    if (!PATRON_UUID.test(productoId) || !PATRON_UUID.test(fotoId)) return 'inexistente';
    return this.prisma.$transaction(async (tx) => {
      if (!(await bloquearProducto(tx, productoId))) return 'inexistente';
      const foto = await tx.foto.findFirst({ where: { id: fotoId, productoId }, select: { claveArchivo: true, esPortada: true } });
      if (foto === null) return 'inexistente';
      const producto = await tx.producto.findUniqueOrThrow({ where: { id: productoId }, select: { activo: true, _count: { select: { fotos: true } } } });
      if (producto.activo && producto._count.fotos === 1) return 'sin-fotos';
      await tx.foto.delete({ where: { id: fotoId } });
      if (foto.esPortada) {
        const siguiente = await tx.foto.findFirst({ where: { productoId }, orderBy: [{ orden: 'asc' }, { id: 'asc' }], select: { id: true } });
        if (siguiente !== null) await tx.foto.update({ where: { id: siguiente.id }, data: { esPortada: true, actualizado: ahora } });
      }
      return { claveArchivo: foto.claveArchivo };
    });
  }
}

const SELECCION_FOTO = { id: true, productoId: true, orden: true, esPortada: true, angulo: true, claveArchivo: true } as const;

type Transaccion = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

/** Serializa las escrituras de fotos de un mismo producto (límite de 6, portada única): bloquea su fila hasta cerrar la transacción. */
async function bloquearProducto(tx: Transaccion, productoId: string): Promise<boolean> {
  const filas = await tx.$queryRaw<readonly { readonly id: string }[]>`SELECT id FROM producto WHERE id = ${productoId}::uuid FOR UPDATE`;
  return filas.length > 0;
}

function fotosDe(tx: Transaccion, productoId: string): Promise<readonly FotoAdmin[]> {
  return tx.foto.findMany({ where: { productoId }, orderBy: [{ orden: 'asc' }, { id: 'asc' }], select: SELECCION_FOTO });
}
