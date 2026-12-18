export interface VocabQuizEntry {
  kana: string;
  kanji?: string;
  romaji: string;
  meaning: string;
}

export interface GeneratedVocabQuestion {
  id: string;
  lessonNumber: number;
  promptWord: string;
  readingHint: string;
  options: string[];
  correctIndex: number;
}

export const LESSON_VOCAB_BY_NUMBER: Record<number, VocabQuizEntry[]> = {
  1: [
    { kana: 'わたし', kanji: '私', romaji: 'watashi', meaning: 'I' },
    { kana: 'わたしたち', romaji: 'watashitachi', meaning: 'we' },
    { kana: 'あなた', romaji: 'anata', meaning: 'you' },
    { kana: 'あのひと', kanji: 'あの人', romaji: 'ano hito', meaning: 'that person' },
    { kana: 'みなさん', kanji: '皆さん', romaji: 'minasan', meaning: 'everyone' },
    { kana: 'せんせい', kanji: '先生', romaji: 'sensei', meaning: 'teacher' },
    { kana: 'きょうし', kanji: '教師', romaji: 'kyoushi', meaning: 'instructor / teacher' },
    { kana: 'がくせい', kanji: '学生', romaji: 'gakusei', meaning: 'student' },
    { kana: 'かいしゃいん', kanji: '会社員', romaji: 'kaishain', meaning: 'company employee' },
    { kana: 'ぎんこういん', kanji: '銀行員', romaji: 'ginkouin', meaning: 'bank employee' },
    { kana: 'いしゃ', kanji: '医者', romaji: 'isha', meaning: 'doctor' },
    { kana: 'けんきゅうしゃ', kanji: '研究者', romaji: 'kenkyuusha', meaning: 'researcher' },
    { kana: 'だいがく', kanji: '大学', romaji: 'daigaku', meaning: 'university' },
    { kana: 'びょういん', kanji: '病院', romaji: 'byouin', meaning: 'hospital' },
    { kana: 'だれ', romaji: 'dare', meaning: 'who' },
    { kana: 'なんさい', kanji: '何歳', romaji: 'nansai', meaning: 'how old' },
  ],
  2: [
    { kana: 'これ', romaji: 'kore', meaning: 'this (near speaker)' },
    { kana: 'それ', romaji: 'sore', meaning: 'that (near listener)' },
    { kana: 'あれ', romaji: 'are', meaning: 'that (over there)' },
    { kana: 'この', romaji: 'kono', meaning: 'this ~' },
    { kana: 'その', romaji: 'sono', meaning: 'that ~' },
    { kana: 'あの', romaji: 'ano', meaning: 'that ~ (over there)' },
    { kana: 'ほん', kanji: '本', romaji: 'hon', meaning: 'book' },
    { kana: 'じしょ', kanji: '辞書', romaji: 'jisho', meaning: 'dictionary' },
    { kana: 'ざっし', kanji: '雑誌', romaji: 'zasshi', meaning: 'magazine' },
    { kana: 'しんぶん', kanji: '新聞', romaji: 'shinbun', meaning: 'newspaper' },
    { kana: 'ノート', romaji: 'nooto', meaning: 'notebook' },
    { kana: 'えんぴつ', kanji: '鉛筆', romaji: 'enpitsu', meaning: 'pencil' },
    { kana: 'かぎ', kanji: '鍵', romaji: 'kagi', meaning: 'key' },
    { kana: 'とけい', kanji: '時計', romaji: 'tokei', meaning: 'watch / clock' },
    { kana: 'かさ', kanji: '傘', romaji: 'kasa', meaning: 'umbrella' },
    { kana: 'かばん', kanji: '鞄', romaji: 'kaban', meaning: 'bag' },
  ],
  3: [
    { kana: 'ここ', romaji: 'koko', meaning: 'here' },
    { kana: 'そこ', romaji: 'soko', meaning: 'there (near listener)' },
    { kana: 'あそこ', romaji: 'asoko', meaning: 'over there' },
    { kana: 'どこ', romaji: 'doko', meaning: 'where' },
    { kana: 'こちら', romaji: 'kochira', meaning: 'this way / here (polite)' },
    { kana: 'そちら', romaji: 'sochira', meaning: 'that way / there (polite)' },
    { kana: 'あちら', romaji: 'achira', meaning: 'over there (polite)' },
    { kana: 'どちら', romaji: 'dochira', meaning: 'which way / where (polite)' },
    { kana: 'きょうしつ', kanji: '教室', romaji: 'kyoushitsu', meaning: 'classroom' },
    { kana: 'しょくどう', kanji: '食堂', romaji: 'shokudou', meaning: 'dining hall / cafeteria' },
    { kana: 'じむしょ', kanji: '事務所', romaji: 'jimusho', meaning: 'office' },
    { kana: 'うけつけ', kanji: '受付', romaji: 'uketsuke', meaning: 'reception desk' },
    { kana: 'へや', kanji: '部屋', romaji: 'heya', meaning: 'room' },
    { kana: 'くつ', kanji: '靴', romaji: 'kutsu', meaning: 'shoes' },
    { kana: 'いくら', romaji: 'ikura', meaning: 'how much' },
    { kana: 'くに', kanji: '国', romaji: 'kuni', meaning: 'country' },
  ],
  4: [
    { kana: 'おきます', kanji: '起きます', romaji: 'okimasu', meaning: 'to wake up / get up' },
    { kana: 'ねます', kanji: '寝ます', romaji: 'nemasu', meaning: 'to sleep / go to bed' },
    { kana: 'はたらきます', kanji: '働きます', romaji: 'hatarakimasu', meaning: 'to work' },
    { kana: 'やすみます', kanji: '休みます', romaji: 'yasumimasu', meaning: 'to rest / take a day off' },
    { kana: 'べんきょうします', kanji: '勉強します', romaji: 'benkyou shimasu', meaning: 'to study' },
    { kana: 'おわります', kanji: '終わります', romaji: 'owarimasu', meaning: 'to finish' },
    { kana: 'ぎんこう', kanji: '銀行', romaji: 'ginkou', meaning: 'bank' },
    { kana: 'ゆうびんきょく', kanji: '郵便局', romaji: 'yuubinkyoku', meaning: 'post office' },
    { kana: 'としょかん', kanji: '図書館', romaji: 'toshokan', meaning: 'library' },
    { kana: 'びじゅつかん', kanji: '美術館', romaji: 'bijutsukan', meaning: 'art museum' },
    { kana: 'いま', kanji: '今', romaji: 'ima', meaning: 'now' },
    { kana: 'あさ', kanji: '朝', romaji: 'asa', meaning: 'morning' },
    { kana: 'ひる', kanji: '昼', romaji: 'hiru', meaning: 'daytime / noon' },
    { kana: 'ばん', kanji: '晩', romaji: 'ban', meaning: 'evening / night' },
    { kana: 'きょう', kanji: '今日', romaji: 'kyou', meaning: 'today' },
    { kana: 'きのう', kanji: '昨日', romaji: 'kinou', meaning: 'yesterday' },
  ],
  5: [
    { kana: 'いきます', kanji: '行きます', romaji: 'ikimasu', meaning: 'to go' },
    { kana: 'きます', kanji: '来ます', romaji: 'kimasu', meaning: 'to come' },
    { kana: 'かえります', kanji: '帰ります', romaji: 'kaerimasu', meaning: 'to return home' },
    { kana: 'がっこう', kanji: '学校', romaji: 'gakkou', meaning: 'school' },
    { kana: 'えき', kanji: '駅', romaji: 'eki', meaning: 'station' },
    { kana: 'ひこうき', kanji: '飛行機', romaji: 'hikouki', meaning: 'airplane' },
    { kana: 'ふね', kanji: '船', romaji: 'fune', meaning: 'ship / boat' },
    { kana: 'でんしゃ', kanji: '電車', romaji: 'densha', meaning: 'train' },
    { kana: 'ちかてつ', kanji: '地下鉄', romaji: 'chikatetsu', meaning: 'subway' },
    { kana: 'じてんしゃ', kanji: '自転車', romaji: 'jitensha', meaning: 'bicycle' },
    { kana: 'ひと', kanji: '人', romaji: 'hito', meaning: 'person' },
    { kana: 'ともだち', kanji: '友達', romaji: 'tomodachi', meaning: 'friend' },
    { kana: 'かぞく', kanji: '家族', romaji: 'kazoku', meaning: 'family' },
    { kana: 'せんしゅう', kanji: '先週', romaji: 'senshuu', meaning: 'last week' },
    { kana: 'こんしゅう', kanji: '今週', romaji: 'konshuu', meaning: 'this week' },
    { kana: 'らいしゅう', kanji: '来週', romaji: 'raishuu', meaning: 'next week' },
  ],
  6: [
    { kana: 'たべます', kanji: '食べます', romaji: 'tabemasu', meaning: 'to eat' },
    { kana: 'のみます', kanji: '飲みます', romaji: 'nomimasu', meaning: 'to drink' },
    { kana: 'みます', kanji: '見ます', romaji: 'mimasu', meaning: 'to see / watch' },
    { kana: 'ききます', kanji: '聞きます', romaji: 'kikimasu', meaning: 'to listen / hear' },
    { kana: 'よみます', kanji: '読みます', romaji: 'yomimasu', meaning: 'to read' },
    { kana: 'かきます', kanji: '書きます', romaji: 'kakimasu', meaning: 'to write / draw' },
    { kana: 'かいます', kanji: '買います', romaji: 'kaimasu', meaning: 'to buy' },
    { kana: 'とります', kanji: '撮ります', romaji: 'torimasu', meaning: 'to take (a photo)' },
    { kana: 'ごはん', kanji: 'ご飯', romaji: 'gohan', meaning: 'meal / cooked rice' },
    { kana: 'みず', kanji: '水', romaji: 'mizu', meaning: 'water' },
    { kana: 'おちゃ', kanji: 'お茶', romaji: 'ocha', meaning: 'tea / green tea' },
    { kana: 'てがみ', kanji: '手紙', romaji: 'tegami', meaning: 'letter' },
    { kana: 'しゃしん', kanji: '写真', romaji: 'shashin', meaning: 'photograph' },
    { kana: 'みせ', kanji: '店', romaji: 'mise', meaning: 'shop / store' },
    { kana: 'しゅくだい', kanji: '宿題', romaji: 'shukudai', meaning: 'homework' },
    { kana: 'いっしょに', kanji: '一緒に', romaji: 'issho ni', meaning: 'together' },
  ],
  7: [
    { kana: 'きります', kanji: '切ります', romaji: 'kirimasu', meaning: 'to cut' },
    { kana: 'おくります', kanji: '送ります', romaji: 'okurimasu', meaning: 'to send' },
    { kana: 'あげます', kanji: '上げます', romaji: 'agemasu', meaning: 'to give' },
    { kana: 'もらいます', kanji: '貰います', romaji: 'moraimasu', meaning: 'to receive' },
    { kana: 'かします', kanji: '貸します', romaji: 'kashimasu', meaning: 'to lend' },
    { kana: 'かります', kanji: '借ります', romaji: 'karimasu', meaning: 'to borrow' },
    { kana: 'おしえます', kanji: '教えます', romaji: 'oshiemasu', meaning: 'to teach / tell' },
    { kana: 'ならいます', kanji: '習います', romaji: 'naraimasu', meaning: 'to learn' },
    { kana: 'て', kanji: '手', romaji: 'te', meaning: 'hand / arm' },
    { kana: 'はし', kanji: '箸', romaji: 'hashi', meaning: 'chopsticks' },
    { kana: 'かみ', kanji: '紙', romaji: 'kami', meaning: 'paper' },
    { kana: 'はな', kanji: '花', romaji: 'hana', meaning: 'flower' },
    { kana: 'にもつ', kanji: '荷物', romaji: 'nimotsu', meaning: 'luggage / parcel' },
    { kana: 'おかね', kanji: 'お金', romaji: 'okane', meaning: 'money' },
    { kana: 'もう', romaji: 'mou', meaning: 'already' },
    { kana: 'まだ', romaji: 'mada', meaning: 'not yet' },
  ],
  8: [
    { kana: 'きれい', kanji: '綺麗', romaji: 'kirei', meaning: 'pretty / clean' },
    { kana: 'しずか', kanji: '静か', romaji: 'shizuka', meaning: 'quiet' },
    { kana: 'にぎやか', kanji: '賑やか', romaji: 'nigiyaka', meaning: 'lively' },
    { kana: 'ゆうめい', kanji: '有名', romaji: 'yuumei', meaning: 'famous' },
    { kana: 'しんせつ', kanji: '親切', romaji: 'shinsetsu', meaning: 'kind' },
    { kana: 'げんき', kanji: '元気', romaji: 'genki', meaning: 'healthy / energetic' },
    { kana: 'べんり', kanji: '便利', romaji: 'benri', meaning: 'convenient' },
    { kana: 'おおきい', kanji: '大きい', romaji: 'ookii', meaning: 'big' },
    { kana: 'ちいさい', kanji: '小さい', romaji: 'chiisai', meaning: 'small' },
    { kana: 'あたらしい', kanji: '新しい', romaji: 'atarashii', meaning: 'new' },
    { kana: 'ふるい', kanji: '古い', romaji: 'furui', meaning: 'old (thing)' },
    { kana: 'たかい', kanji: '高い', romaji: 'takai', meaning: 'expensive / high / tall' },
    { kana: 'やすい', kanji: '安い', romaji: 'yasui', meaning: 'inexpensive / cheap' },
    { kana: 'おもしろい', kanji: '面白い', romaji: 'omoshiroi', meaning: 'interesting' },
    { kana: 'まち', kanji: '町', romaji: 'machi', meaning: 'town / city' },
    { kana: 'やま', kanji: '山', romaji: 'yama', meaning: 'mountain' },
  ],
  9: [
    { kana: 'わかります', kanji: '分かります', romaji: 'wakarimasu', meaning: 'to understand' },
    { kana: 'すき', kanji: '好き', romaji: 'suki', meaning: 'to like / favorite' },
    { kana: 'きらい', kanji: '嫌い', romaji: 'kirai', meaning: 'to dislike' },
    { kana: 'じょうず', kanji: '上手', romaji: 'jouzu', meaning: 'good at / skillful' },
    { kana: 'へた', kanji: '下手', romaji: 'heta', meaning: 'poor at' },
    { kana: 'りょうり', kanji: '料理', romaji: 'ryouri', meaning: 'cooking / dish' },
    { kana: 'のみもの', kanji: '飲み物', romaji: 'nomimono', meaning: 'drinks / beverages' },
    { kana: 'おんがく', kanji: '音楽', romaji: 'ongaku', meaning: 'music' },
    { kana: 'うた', kanji: '歌', romaji: 'uta', meaning: 'song' },
    { kana: 'え', kanji: '絵', romaji: 'e', meaning: 'picture / drawing' },
    { kana: 'かんじ', kanji: '漢字', romaji: 'kanji', meaning: 'kanji characters' },
    { kana: 'じかん', kanji: '時間', romaji: 'jikan', meaning: 'time' },
    { kana: 'ようじ', kanji: '用事', romaji: 'youji', meaning: 'errand / business' },
    { kana: 'やくそく', kanji: '約束', romaji: 'yakusoku', meaning: 'promise / appointment' },
    { kana: 'すこし', kanji: '少し', romaji: 'sukoshi', meaning: 'a little' },
    { kana: 'どうして', romaji: 'doushite', meaning: 'why' },
  ],
  10: [
    { kana: 'います', romaji: 'imasu', meaning: 'to exist (animate)' },
    { kana: 'あります', romaji: 'arimasu', meaning: 'to exist (inanimate)' },
    { kana: 'おとこのひと', kanji: '男の人', romaji: 'otoko no hito', meaning: 'man' },
    { kana: 'おんなのひと', kanji: '女の人', romaji: 'onna no hito', meaning: 'woman' },
    { kana: 'おとこのこ', kanji: '男の子', romaji: 'otoko no ko', meaning: 'boy' },
    { kana: 'おんなのこ', kanji: '女の子', romaji: 'onna no ko', meaning: 'girl' },
    { kana: 'いぬ', kanji: '犬', romaji: 'inu', meaning: 'dog' },
    { kana: 'ねこ', kanji: '猫', romaji: 'neko', meaning: 'cat' },
    { kana: 'き', kanji: '木', romaji: 'ki', meaning: 'tree / wood' },
    { kana: 'もの', kanji: '物', romaji: 'mono', meaning: 'thing' },
    { kana: 'うえ', kanji: '上', romaji: 'ue', meaning: 'on / above' },
    { kana: 'した', kanji: '下', romaji: 'shita', meaning: 'under / below' },
    { kana: 'なか', kanji: '中', romaji: 'naka', meaning: 'inside' },
    { kana: 'となり', kanji: '隣', romaji: 'tonari', meaning: 'next to' },
    { kana: 'まえ', kanji: '前', romaji: 'mae', meaning: 'in front of / before' },
    { kana: 'うしろ', kanji: '後ろ', romaji: 'ushiro', meaning: 'behind' },
  ],
};

function shuffleArray<T>(items: T[], seedOffset = 0): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.abs((i * 7 + seedOffset * 13 + 3)) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function buildLessonVocabQuestions(
  lessonNumber: number,
  roundSeed = 0
): GeneratedVocabQuestion[] {
  const pool = LESSON_VOCAB_BY_NUMBER[lessonNumber] ?? LESSON_VOCAB_BY_NUMBER[1];
  const ordered = shuffleArray(pool, roundSeed);

  return ordered.slice(0, 6).map((item, idx) => {
    const distractors = shuffleArray(
      pool.filter((other) => other.meaning !== item.meaning),
      roundSeed + idx + 1
    )
      .slice(0, 3)
      .map((d) => d.meaning);

    const options = shuffleArray([item.meaning, ...distractors], roundSeed + idx + 5);
    const correctIndex = options.indexOf(item.meaning);

    return {
      id: `l${lessonNumber}-q${idx}-${roundSeed}`,
      lessonNumber,
      promptWord: item.kanji ? `${item.kanji} (${item.kana})` : item.kana,
      readingHint: item.romaji,
      options,
      correctIndex,
    };
  });
}