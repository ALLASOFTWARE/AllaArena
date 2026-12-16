import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { validateDatabaseUrl } from './src/config/env.js';

const mode = process.env.NODE_ENV || 'development';
if (!['development', 'test'].includes(mode)) throw new Error('NODE_ENV não autorizado');
const url = process.env.DATABASE_URL ? validateDatabaseUrl(process.env.DATABASE_URL, mode) : undefined;
export default defineConfig({ schema: 'prisma/schema.prisma', datasource: { url } });
