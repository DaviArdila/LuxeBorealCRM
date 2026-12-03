import { Module } from '@nestjs/common';
import { GeografiaModule } from '../geografia/index.js';
import { MediosModule } from '../medios/index.js';
import { PrismaModule } from '../../plataforma/prisma/index.js';
import { RedisModule } from '../../plataforma/redis/index.js';
import { AdministrarCobertura } from './aplicacion/administrar-cobertura.js';
import { AdministrarTarifas } from './aplicacion/administrar-tarifas.js';
import { BuscarProductos } from './aplicacion/buscar-productos.js';
import { ConsultarProductosAdmin } from './aplicacion/consultar-productos-admin.js';
import { CotizarEnvio } from './aplicacion/cotizar-envio.js';
import { CrearProducto } from './aplicacion/crear-producto.js';
import { EditarProducto } from './aplicacion/editar-producto.js';
import { GestionarFotos } from './aplicacion/gestionar-fotos.js';
import { ListarProductosActivos } from './aplicacion/listar-productos-activos.js';
import { ObtenerCatalogoCompacto } from './aplicacion/obtener-catalogo-compacto.js';
import { ObtenerFotosProducto } from './aplicacion/obtener-fotos-producto.js';
import { ObtenerFichaProducto } from './aplicacion/obtener-ficha-producto.js';
import { ObtenerNombreProducto } from './aplicacion/obtener-nombre-producto.js';
import { SubirFoto } from './aplicacion/subir-foto.js';
import { CoberturaController } from './interfaz/cobertura.controller.js';
import { FotosController } from './interfaz/fotos.controller.js';
import { ProductosController } from './interfaz/productos.controller.js';
import { TarifasController } from './interfaz/tarifas.controller.js';
import { CacheCatalogoRedis } from './infraestructura/cache-catalogo-redis.js';
import { RepositorioCatalogoAdminPrisma } from './infraestructura/repositorio-catalogo-admin-prisma.js';
import { RepositorioEnvioAdminPrisma } from './infraestructura/repositorio-envio-admin-prisma.js';
import { RepositorioEnvioPrisma } from './infraestructura/repositorio-envio-prisma.js';
import { RepositorioParametroCatalogoPrisma } from './infraestructura/repositorio-parametro-prisma.js';
import { RepositorioProductoPrisma } from './infraestructura/repositorio-producto-prisma.js';
import { InvalidarCacheCatalogo } from './aplicacion/invalidar-cache-catalogo.js';
import { CACHE_CATALOGO } from './puertos/cache-catalogo.js';
import { REPOSITORIO_CATALOGO_ADMIN } from './puertos/repositorio-catalogo-admin.js';
import { REPOSITORIO_ENVIO_ADMIN } from './puertos/repositorio-envio-admin.js';
import { REPOSITORIO_ENVIO } from './puertos/repositorio-envio.js';
import { REPOSITORIO_PARAMETRO_CATALOGO } from './puertos/repositorio-parametro.js';
import { REPOSITORIO_PRODUCTO } from './puertos/repositorio-producto.js';

/**
 * Módulo de catálogo (design.md, tabla "Módulos tocados y dependencias"): depende de
 * `modulos/geografia` (tarifas y cobertura por código DANE) y de `modulos/medios` (`ALMACENAMIENTO`
 * para las fotos). Registra los adaptadores Prisma y Redis detrás de sus puertos y los casos de uso. `RedisModule`
 * se importa explícito porque, a diferencia de `plataforma/reloj`, no es `@Global()` (skill
 * `luxeboreal-arquitectura`); `CLOCK` le llega a `CacheCatalogoRedis` sin import
 * adicional. `AppModule` no lo registra: lo importa `AgenteModule` (Fase 07b), que envuelve sus casos de uso
 * en las herramientas del LLM.
 */
@Module({
  imports: [PrismaModule, RedisModule, GeografiaModule, MediosModule],
  controllers: [ProductosController, FotosController, TarifasController, CoberturaController],
  providers: [
    { provide: REPOSITORIO_PRODUCTO, useClass: RepositorioProductoPrisma },
    { provide: REPOSITORIO_ENVIO, useClass: RepositorioEnvioPrisma },
    { provide: REPOSITORIO_ENVIO_ADMIN, useClass: RepositorioEnvioAdminPrisma },
    { provide: REPOSITORIO_PARAMETRO_CATALOGO, useClass: RepositorioParametroCatalogoPrisma },
    { provide: REPOSITORIO_CATALOGO_ADMIN, useClass: RepositorioCatalogoAdminPrisma },
    { provide: CACHE_CATALOGO, useClass: CacheCatalogoRedis },
    ObtenerFichaProducto,
    ObtenerNombreProducto,
    ListarProductosActivos,
    BuscarProductos,
    ObtenerFotosProducto,
    ObtenerCatalogoCompacto,
    CotizarEnvio,
    InvalidarCacheCatalogo,
    CrearProducto,
    EditarProducto,
    SubirFoto,
    GestionarFotos,
    ConsultarProductosAdmin,
    AdministrarTarifas,
    AdministrarCobertura,
  ],
  exports: [
    ObtenerFichaProducto,
    ObtenerNombreProducto,
    ListarProductosActivos,
    BuscarProductos,
    ObtenerFotosProducto,
    ObtenerCatalogoCompacto,
    CotizarEnvio,
    InvalidarCacheCatalogo,
  ],
})
export class CatalogoModule {}
