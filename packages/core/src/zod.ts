import { config } from 'zod';

/** Without this, Zod tries to build code from text, which our content security policy blocks. */
config({ jitless: true });
