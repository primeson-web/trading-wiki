// Лента для Telegram-бота: /prop-rules.json. Отдаёт только сверенное.
import data from '../data/prop-watch.json';
import { publicFeed } from '../../tools/prop-rules.mjs';

export const GET = () => Response.json(publicFeed(data));
