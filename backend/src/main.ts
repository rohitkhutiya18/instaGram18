import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { GlobalErrorFilter } from './filter/global-error-filter/global-error-filter';
import cookieParser from 'cookie-parser'
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalFilters(new GlobalErrorFilter());
  app.use(cookieParser())
  app.enableCors({
    origin:"http://localhost:5173",
    credentials: true,
  })
  const PORT = Number(process.env.PORT) || 3000;
  await app.listen(PORT, '0.0.0.0');
  console.log(`Server is running on http://localhost:${PORT}`);
}
bootstrap();
