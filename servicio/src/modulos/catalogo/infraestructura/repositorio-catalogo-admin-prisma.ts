import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../plataforma/prisma/index.js';
import type { ProductoAdmin } from '../dominio/producto-admin.js';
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
}
