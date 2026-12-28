import data from './prop-firms.json';
import { publicFeed, validate } from '../../tools/prop-rules.mjs';
import type { Firm } from '../lib/firms';

const errors = validate(data);
if (errors.length) throw new Error(`prop-firms.json:\n${errors.join('\n')}`);

/** Превью с выдуманными цифрами: метка `demo` в данных. На сайт такое не собирается. */
export const DEMO = 'demo' in data;
if (DEMO && !process.env.PROP_DEMO) throw new Error('В prop-firms.json выдуманные данные для превью');

export const { firms, pending, changes } = publicFeed(data) as { firms: Firm[]; pending: string[]; changes: any[] };
