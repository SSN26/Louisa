import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

async function startLocalDevApi() {
  const candidateDir = path.resolve(__dirname, '..');
  const coreApiDir = fs.existsSync(path.join(candidateDir, 'prisma', 'schema.prisma'))
    ? candidateDir
    : path.resolve(__dirname, '../..');
  const pgSchemaPath = path.join(coreApiDir, 'prisma', 'schema.prisma');
  const devSchemaPath = path.join(coreApiDir, 'prisma', 'schema.dev.sqlite.prisma');
  const devDbPath = path.join(coreApiDir, 'prisma', 'louisa-dev.db');

  const pgSchema = fs.readFileSync(pgSchemaPath, 'utf8');
  const sqliteSchema = pgSchema
    .replace('provider = "postgresql"', 'provider = "sqlite"')
    .replace(
      'generator client {\n  provider = "prisma-client-js"\n}',
      'generator client {\n  provider = "prisma-client-js"\n  output   = "../node_modules/.prisma/dev-client"\n}'
    );
  fs.writeFileSync(devSchemaPath, sqliteSchema, 'utf8');

  const env = { ...process.env, DATABASE_URL: `file:${devDbPath}` };
  execSync(`npx prisma generate --schema "${devSchemaPath}"`, { cwd: coreApiDir, env, stdio: 'inherit' });
  execSync(`npx prisma db push --schema "${devSchemaPath}" --skip-generate`, {
    cwd: coreApiDir,
    env,
    stdio: 'inherit',
  });

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require(path.join(coreApiDir, 'node_modules', '.prisma', 'dev-client'));
  const devPrisma = new PrismaClient({ datasources: { db: { url: `file:${devDbPath}` } } });
  await devPrisma.$connect();

  const { seedLouisaDatabase } = await import('./seed');
  await seedLouisaDatabase(devPrisma);

  process.env.SKIP_PRISMA_AUTO_CONNECT = 'true';
  process.env.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005';

  const { AppModule } = await import('./app.module');
  const { PrismaService } = await import('./prisma/prisma.service');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PrismaService)
    .useValue(devPrisma)
    .compile();

  const app = moduleRef.createNestApplication();
  app.use(helmet());
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Louisa AI Laboratory Intelligence Core API')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  console.log(`Louisa Core API (Local SQLite Dev Mode) listening on http://localhost:${port}`);
}

startLocalDevApi().catch((err) => {
  console.error(err);
  process.exit(1);
});
