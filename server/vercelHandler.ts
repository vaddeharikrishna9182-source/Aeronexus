import dotenv from 'dotenv';
import { createApiApp } from './app.ts';

dotenv.config();

const app = createApiApp();

export default app;
