import type { LobbyCardId } from './catalog';
import type { GameType } from '../../contracts/room';
import decrypto360 from '../../assets/lobby/covers/decrypto-cover-360.webp?no-inline';
import decrypto128 from '../../assets/lobby/covers/decrypto-cover-360-128.webp?no-inline';
import decrypto680 from '../../assets/lobby/covers/decrypto-cover-680.webp?no-inline';
import codenames360 from '../../assets/lobby/covers/codenames-cover-360.webp?no-inline';
import codenames128 from '../../assets/lobby/covers/codenames-cover-360-128.webp?no-inline';
import codenames680 from '../../assets/lobby/covers/codenames-cover-680.webp?no-inline';
import dramaBar360 from '../../assets/lobby/covers/drama-bar-cover-v2-360.webp?no-inline';
import dramaBar128 from '../../assets/lobby/covers/drama-bar-cover-v2-360-128.webp?no-inline';
import dramaBar680 from '../../assets/lobby/covers/drama-bar-cover-v2-680.webp?no-inline';
import secondWind360 from '../../assets/lobby/covers/second-wind-cover-v2-360.webp?no-inline';
import secondWind128 from '../../assets/lobby/covers/second-wind-cover-v2-360-128.webp?no-inline';
import secondWind680 from '../../assets/lobby/covers/second-wind-cover-v2-680.webp?no-inline';
import ceo360 from '../../assets/lobby/covers/ceo-cover-v2-360.webp?no-inline';
import ceo128 from '../../assets/lobby/covers/ceo-cover-v2-360-128.webp?no-inline';
import ceo680 from '../../assets/lobby/covers/ceo-cover-v2-680.webp?no-inline';
import musicquiz360 from '../../assets/lobby/covers/musicquiz-cover-v2-360.webp?no-inline';
import musicquiz128 from '../../assets/lobby/covers/musicquiz-cover-v2-360-128.webp?no-inline';
import musicquiz680 from '../../assets/lobby/covers/musicquiz-cover-v2-680.webp?no-inline';
import quacks360 from '../../assets/lobby/covers/quacks-cover-v2-360.webp?no-inline';
import quacks128 from '../../assets/lobby/covers/quacks-cover-v2-360-128.webp?no-inline';
import quacks680 from '../../assets/lobby/covers/quacks-cover-v2-680.webp?no-inline';
import bluff360 from '../../assets/lobby/covers/bluff-cover-v2-360.webp?no-inline';
import bluff128 from '../../assets/lobby/covers/bluff-cover-v2-360-128.webp?no-inline';
import bluff680 from '../../assets/lobby/covers/bluff-cover-v2-680.webp?no-inline';
import trpg360 from '../../assets/lobby/covers/trpg-cover-v2-360.webp?no-inline';
import trpg128 from '../../assets/lobby/covers/trpg-cover-v2-360-128.webp?no-inline';
import trpg680 from '../../assets/lobby/covers/trpg-cover-v2-680.webp?no-inline';
import poker360 from '../../assets/lobby/covers/poker-cover-v2-360.webp?no-inline';
import poker128 from '../../assets/lobby/covers/poker-cover-v2-360-128.webp?no-inline';
import poker680 from '../../assets/lobby/covers/poker-cover-v2-680.webp?no-inline';
import thunder360 from '../../assets/lobby/covers/thunder-cover-v2-360.webp?no-inline';
import thunder128 from '../../assets/lobby/covers/thunder-cover-v2-360-128.webp?no-inline';
import thunder680 from '../../assets/lobby/covers/thunder-cover-v2-680.webp?no-inline';
import majority360 from '../../assets/lobby/covers/majority-cover-v2-360.webp?no-inline';
import majority128 from '../../assets/lobby/covers/majority-cover-v2-360-128.webp?no-inline';
import majority680 from '../../assets/lobby/covers/majority-cover-v2-680.webp?no-inline';
import gift360 from '../../assets/lobby/covers/gift-cover-v2-360.webp?no-inline';
import gift128 from '../../assets/lobby/covers/gift-cover-v2-360-128.webp?no-inline';
import gift680 from '../../assets/lobby/covers/gift-cover-v2-680.webp?no-inline';
import draw360 from '../../assets/lobby/covers/draw-cover-v2-360.webp?no-inline';
import draw128 from '../../assets/lobby/covers/draw-cover-v2-360-128.webp?no-inline';
import draw680 from '../../assets/lobby/covers/draw-cover-v2-680.webp?no-inline';
import market360 from '../../assets/lobby/covers/market-cover-v2-360.webp?no-inline';
import market680 from '../../assets/lobby/covers/market-cover-v2-680.webp?no-inline';
import lounge360 from '../../assets/lobby/covers/lounge-cover-v2-360.webp?no-inline';
import lounge680 from '../../assets/lobby/covers/lounge-cover-v2-680.webp?no-inline';
import coc360 from '../../assets/lobby/cthulhu-fog-360.webp?no-inline';
import coc128 from '../../assets/lobby/cthulhu-fog-360-128.webp?no-inline';
import coc680 from '../../assets/lobby/cthulhu-fog-680.webp?no-inline';

function responsiveCover(thumb: string, large: string, small?: string) {
  return { src: thumb, srcset: `${thumb} 360w, ${large} 680w`, small };
}

export const lobbyCovers = {
  decrypto: responsiveCover(decrypto360, decrypto680, decrypto128),
  codenames: responsiveCover(codenames360, codenames680, codenames128),
  'drama-bar': responsiveCover(dramaBar360, dramaBar680, dramaBar128),
  'second-wind': responsiveCover(secondWind360, secondWind680, secondWind128),
  ceo: responsiveCover(ceo360, ceo680, ceo128),
  musicquiz: responsiveCover(musicquiz360, musicquiz680, musicquiz128),
  quacks: responsiveCover(quacks360, quacks680, quacks128),
  bluff: responsiveCover(bluff360, bluff680, bluff128),
  trpg: responsiveCover(trpg360, trpg680, trpg128),
  poker: responsiveCover(poker360, poker680, poker128),
  thunder: responsiveCover(thunder360, thunder680, thunder128),
  majority: responsiveCover(majority360, majority680, majority128),
  gift: responsiveCover(gift360, gift680, gift128),
  draw: responsiveCover(draw360, draw680, draw128),
  market: responsiveCover(market360, market680),
  lounge: responsiveCover(lounge360, lounge680),
  coc: responsiveCover(coc360, coc680, coc128),
} satisfies Record<LobbyCardId, ReturnType<typeof responsiveCover>>;

export function waitingCover(type: GameType) {
  const key = type === 'brainwave' || type === 'minimal' || type === 'telephone' ? 'draw' : type;
  const { src, small } = lobbyCovers[key];
  return { src, srcset: small ? `${small} 128w, ${src} 360w` : undefined };
}
