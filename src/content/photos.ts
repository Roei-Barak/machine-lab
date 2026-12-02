/** Real photographs from Wikimedia Commons, hot-linked (not copied). The licence is stated on each file page. */
export type Photo = { file: string; he: string; en: string; author: string }
export const PHOTOS: Record<string, Photo[]> = {
  'suzuki-jimny-15-5mt-4wd': [
    { file: 'JMN18 Suzuki Jimny Sierra JC JB74 1.jpg', he: 'חזית', en: 'Front', author: 'Shirley 501JFW' },
    { file: 'Suzuki Jimny SIERRA JC (3BA-JB74W-GJCR-J) front.jpg', he: 'חזית, זווית', en: 'Front three-quarter', author: 'Tokumeigakarinoaoshima' },
    { file: 'Suzuki Jimny SIERRA JC (3BA-JB74W-GJCR-J) interior.jpg', he: 'תא נהג', en: 'Interior', author: 'Tokumeigakarinoaoshima' },
    { file: '2019 Suzuki JIMNY JB74W (inter.) K15B (190428).jpg', he: 'מנוע K15B', en: 'K15B engine', author: 'オーバードライブ83' },
  ],
}
export const commonsThumb = (file: string, w = 720) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`
export const commonsPage = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`
