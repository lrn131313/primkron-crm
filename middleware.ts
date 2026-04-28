import { next, rewrite } from '@vercel/functions';

export const config = {
  matcher: ['/partajare/masina/:token*', '/partajare/comparare/:token*'],
};

const CRAWLER_UA_PATTERNS = [
  /facebookexternalhit/i,
  /facebot/i,
  /twitterbot/i,
  /linkedinbot/i,
  /slackbot/i,
  /telegrambot/i,
  /whatsapp/i,
  /discordbot/i,
  /pinterest/i,
  /redditbot/i,
  /applebot/i,
  /googlebot/i,
  /bingbot/i,
  /vkshare/i,
  /skypeuripreview/i,
  /embedly/i,
  /quora link preview/i,
  /yandex/i,
];

function isCrawler(ua: string): boolean {
  return CRAWLER_UA_PATTERNS.some((re) => re.test(ua));
}

export default function middleware(request: Request) {
  const ua = request.headers.get('user-agent') ?? '';
  if (!isCrawler(ua)) return next();

  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // /partajare/{masina|comparare}/{token}
  if (parts.length < 3 || parts[0] !== 'partajare') return next();

  const segment = parts[1];
  const token = parts[2];
  const type = segment === 'masina' ? 'car' : segment === 'comparare' ? 'comparison' : null;
  if (!type) return next();

  const target = new URL('/api/share-meta', request.url);
  target.searchParams.set('type', type);
  target.searchParams.set('token', token);
  return rewrite(target);
}
