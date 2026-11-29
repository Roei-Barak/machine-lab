import type { L, SystemId } from './catalog'
import { COMPONENT_BY_TYPE } from './catalog'

export interface ExtLink { title: L; url: string; source: string; kind: 'video' | 'animation' | 'article' }

const ENGINE: ExtLink = {
  title: { he: 'איך מנוע רכב עובד – אנימציה תלת-ממדית', en: 'How a Car Engine Works – 3D animated infographic' },
  url: 'https://animagraffs.com/how-a-car-engine-works', source: 'Animagraffs', kind: 'animation',
}
const DIFF_FILM: ExtLink = {
  title: { he: '"Around the Corner" (1937) – הסרט הקלאסי על הדיפרנציאל (נחלת הכלל)', en: '“Around the Corner” (1937) – the classic differential film (public domain)' },
  url: 'https://archive.org/details/Aroundth1937', source: 'Internet Archive', kind: 'video',
}
const DIFF_FILM_YT: ExtLink = { ...DIFF_FILM, title: { he: 'אותו סרט ביוטיוב', en: 'Same film on YouTube' }, url: 'https://www.youtube.com/watch?v=yYAw79386WI', source: 'YouTube' }
const DIFF_LESICS: ExtLink = {
  title: { he: 'איך דיפרנציאל עובד – הסבר מונפש', en: 'How does a differential work? – animated explainer' },
  url: 'https://lesics.com/how-does-a-differential-work.html', source: 'Lesics (Learn Engineering)', kind: 'animation',
}
const DIFF_HSW: ExtLink = {
  title: { he: 'How Differentials Work', en: 'How Differentials Work' },
  url: 'https://auto.howstuffworks.com/differential.htm', source: 'HowStuffWorks', kind: 'article',
}
const MT_LESICS: ExtLink = {
  title: { he: 'תיבת הילוכים ידנית – איך היא עובדת (כולל סינכרון והילוך אחורי)', en: 'Manual transmission – how it works (incl. synchromesh & reverse)' },
  url: 'https://lesics.com/manual-transmission-how-it-works.html', source: 'Lesics (Learn Engineering)', kind: 'animation',
}
const MT_HSW: ExtLink = {
  title: { he: 'How Manual Transmissions Work', en: 'How Manual Transmissions Work' },
  url: 'https://www.howstuffworks.com/transmission.htm', source: 'HowStuffWorks', kind: 'article',
}
const COOLING: ExtLink = {
  title: { he: 'How Car Cooling Systems Work', en: 'How Car Cooling Systems Work' },
  url: 'https://auto.howstuffworks.com/cooling-system.htm', source: 'HowStuffWorks', kind: 'article',
}
const LUBE: ExtLink = {
  title: { he: 'How the Engine Lubrication System Works', en: 'How the Engine Lubrication System Works' },
  url: 'https://www.yourmechanic.com/article/how-the-engine-lubrication-system-works', source: 'YourMechanic', kind: 'article',
}

const BY_TYPE: Record<string, ExtLink[]> = {
  differential: [DIFF_FILM, DIFF_FILM_YT, DIFF_LESICS, DIFF_HSW],
  finalDrive: [DIFF_LESICS, DIFF_FILM],
  halfShaft: [DIFF_FILM, DIFF_LESICS],
  gearSet: [MT_LESICS, MT_HSW], synchronizer: [MT_LESICS, MT_HSW], gearbox: [MT_LESICS, MT_HSW], clutch: [MT_LESICS, MT_HSW],
  oilPump: [LUBE, ENGINE], oilPan: [LUBE, ENGINE],
  radiator: [COOLING, ENGINE], thermostat: [COOLING], waterPump: [COOLING, ENGINE],
}
const BY_SYSTEM: Partial<Record<SystemId, ExtLink[]>> = {
  engineCore: [ENGINE], valvetrain: [ENGINE], fuelIgnition: [ENGINE], airExhaust: [ENGINE], lubeCooling: [ENGINE],
  drivetrain: [MT_LESICS, DIFF_FILM], chassis: [DIFF_FILM],
}

export function linksFor(type: string): ExtLink[] {
  return BY_TYPE[type] ?? BY_SYSTEM[COMPONENT_BY_TYPE[type]?.system] ?? []
}
