// Colors and paint shared by all models.
import { C, PAINT, lit, slot } from './build.js';

export const WOOD = C('#8a5630'),
  DARK = C('#4a2f1e'),
  TAR = C('#2c211b'),
  PLANK = C('#c79a63'),
  CREAM = C('#f6ecd6'),
  WHITE = C('#ffffff'),
  ROPE = C('#7a6245'),
  IRON = C('#2b2f36'),
  STEEL = C('#8d99a6'),
  BRASS = C('#d9a441'),
  LAMP = lit(C('#ffc56b')),
  EMBER = lit(C('#ff6a1f')),
  GHOST = lit(C('#8ffbe0')),
  RED_LAMP = lit(C('#ff3b1f'));
export const FLAG = slot(PAINT.FLAG),
  HULL = slot(PAINT.HULL),
  DECK = slot(PAINT.DECK),
  TRIM = slot(PAINT.TRIM);
