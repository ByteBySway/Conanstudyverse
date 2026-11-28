import type { Request, Response } from 'express';
import { createApiApp } from '../server/createApiApp.ts';

const app = createApiApp();

export default function handler(req: Request, res: Response): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req, res, (err?: unknown) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}
