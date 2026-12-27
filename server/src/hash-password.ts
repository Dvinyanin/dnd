import { createInterface } from 'node:readline/promises';
import { passwordSchema } from '@dnd/shared';
import { hashPassword } from './password.ts';

const lines = createInterface({ input: process.stdin, output: process.stderr });
const password = await lines.question('Password: ');
lines.close();

if (passwordSchema.safeParse(password).success) {
  console.log(await hashPassword(password));
} else {
  console.error('The password must have at least 8 characters');
  process.exitCode = 1;
}
