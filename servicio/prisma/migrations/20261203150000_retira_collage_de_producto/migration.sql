-- Retira el collage y su hash del importador (13b, Q1): ningun codigo los lee ni los escribe.
ALTER TABLE "producto" DROP COLUMN "clave_collage",
DROP COLUMN "fotos_hash";
