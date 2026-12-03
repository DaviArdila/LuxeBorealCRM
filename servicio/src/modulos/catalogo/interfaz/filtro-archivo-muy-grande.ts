import { Catch, PayloadTooLargeException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { construirProblema } from '../../../plataforma/errores/index.js';

interface SolicitudHttp {
  readonly url?: string;
}

interface RespuestaHttp {
  status(codigo: number): this;
  type(tipo: string): this;
  json(cuerpo: unknown): void;
}

/**
 * Traduce el `413` que lanza el interceptor de subida (multer corta el archivo al pasar de 10 MB, D4) al problema RFC 9457
 * `archivo-muy-grande` (CAT19). El filtro global deja pasar toda `HttpException` ajena a la aplicación, así que este se
 * aplica solo a la ruta de subida.
 */
@Catch(PayloadTooLargeException)
export class FiltroArchivoMuyGrande implements ExceptionFilter {
  catch(_excepcion: PayloadTooLargeException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const problema = construirProblema('archivo-muy-grande', { instance: http.getRequest<SolicitudHttp>().url });
    http.getResponse<RespuestaHttp>().status(problema.status).type('application/problem+json').json(problema);
  }
}
