import { Module } from '@nestjs/common';
import { PrismaModule } from '../../plataforma/prisma/index.js';
import { GeografiaController } from './interfaz/geografia.controller.js';
import { SembrarGeografia } from './aplicacion/sembrar-geografia.js';
import { RepositorioGeografiaPrisma } from './infraestructura/repositorio-geografia-prisma.js';
import { REPOSITORIO_GEOGRAFIA } from './puertos/repositorio-geografia.js';

/**
 * Módulo del catálogo geográfico DANE (design.md D8): hoja del monolito, no depende de ningún otro
 * módulo de negocio; lo importa `CatalogoModule`. Desde la Fase 13b expone la lectura de solo consulta de departamentos y
 * ciudades para los selectores del back office (GEO1). Es la raíz de composición del módulo: la única pieza fuera de `infraestructura/`
 * que puede importar `plataforma/prisma` (PER14). `SembrarGeografia` (T4) se exporta para que
 * `scripts/sembrar-geografia.ts` lo resuelva desde su contexto Nest sin HTTP.
 */
@Module({
  imports: [PrismaModule],
  controllers: [GeografiaController],
  providers: [
    { provide: REPOSITORIO_GEOGRAFIA, useClass: RepositorioGeografiaPrisma },
    SembrarGeografia,
  ],
  exports: [REPOSITORIO_GEOGRAFIA, SembrarGeografia],
})
export class GeografiaModule {}
