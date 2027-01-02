(() => {
  const SINGLE_VOWELS = 'iɪeɛæaɑɒɔoʊuʌəɜɝɚɨɐɞʉ';
  const DIPHTHONGS = ['eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'əʊ', 'oʊ', 'eə', 'ɛə', 'ʊə'];
  /** Written under a vowel that is no syllable of its own. */
  const NO_SYLLABLE = '\u032f';
  const LAX_VOWELS = new Set(['ɪ', 'e', 'ɛ', 'æ', 'a', 'ɑ', 'ɒ', 'ʌ', 'ʊ', 'ɞ']);
  const SAME_SOUND = { ɹ: 'r', ɻ: 'r', ɾ: 't', ɫ: 'l', g: 'ɡ', ɱ: 'm', ʤ: 'dʒ', ʧ: 'tʃ' };

  const CONSONANT_SPELLINGS = {
    p: ['p', 'pp'],
    b: ['b', 'bb'],
    t: ['t', 'tt', 'ed', 'th', 'bt'],
    d: ['d', 'dd', 'ed'],
    k: ['k', 'c', 'cc', 'ck', 'cq', 'ch', 'q', 'qu', 'que', 'x'],
    ɡ: ['g', 'gg', 'gh', 'gu', 'x'],
    f: ['f', 'ff', 'ph', 'gh'],
    v: ['v', 'f', 've'],
    θ: ['th'],
    ð: ['th'],
    s: ['s', 'ss', 'c', 'ce', 'sc', 'ps', 'st'],
    z: ['z', 'zz', 's', 'ss'],
    ʃ: ['sh', 'ti', 'ci', 'si', 'ssi', 'ch', 's', 'ss', 'sci', 'c'],
    ʒ: ['si', 's', 'g', 'z', 'ge'],
    tʃ: ['ch', 'tch', 't', 'ti', 'c'],
    dʒ: ['j', 'g', 'dg', 'dge', 'd', 'gi', 'dj'],
    m: ['m', 'mm', 'mb', 'mn'],
    n: ['n', 'nn', 'kn', 'gn'],
    ŋ: ['ng', 'n'],
    l: ['l', 'll', 'le'],
    r: ['r', 'rr', 'wr', 'rh'],
    w: ['w', 'wh', 'u', ''],
    j: ['y', 'i', ''],
    h: ['h', 'wh']
  };
  const COMMON_VOWEL_TEAMS = new Set(
    'ai ay au aw ea ee ei eu ew ey ie oa oe oi oo ou ow oy ue ui uy eau eigh igh augh ough'.split(' ')
  );
  // Some accents drop the r sound, so these vowels may own the letter r
  const R_VOWELS = new Set(['ə', 'ɚ', 'ɜ', 'ɝ', 'ɔ', 'ɑ', 'eə', 'ɛə', 'ʊə', 'ɪə']);

  const RARE_SPELLING_COST = 0.8;
  const SILENT_LETTER_COST = 1;
  const SILENT_E_COST = 0.3;
  const UNWRITTEN_VOWEL_COST = 1.5;
  const MAX_COST_PER_SOUND = 0.4;

  const LEGAL_ONSETS = new Set(
    'pr pl br bl tr dr kr kl ɡr ɡl fr fl θr ʃr tw dw kw ɡw sw pj bj tj dj kj fj vj mj nj hj'.split(' ')
  );

  const NOUN = 'noun';
  const VERB = 'verb';
  // [stressed on the first syllable, stressed on the second syllable, label of the first]
  const STRESS_PAIRS = {
    conduct: ['con·duct', 'con·duct'],
    conflict: ['con·flict', 'con·flict'],
    contest: ['con·test', 'con·test'],
    contract: ['con·tract', 'con·tract'],
    contrast: ['con·trast', 'con·trast'],
    convert: ['con·vert', 'con·vert'],
    convict: ['con·vict', 'con·vict'],
    decrease: ['de·crease', 'de·crease'],
    desert: ['des·ert', 'de·sert'],
    digest: ['di·gest', 'di·gest'],
    export: ['ex·port', 'ex·port'],
    extract: ['ex·tract', 'ex·tract'],
    import: ['im·port', 'im·port'],
    increase: ['in·crease', 'in·crease'],
    insult: ['in·sult', 'in·sult'],
    object: ['ob·ject', 'ob·ject'],
    perfect: ['per·fect', 'per·fect', 'adjective'],
    permit: ['per·mit', 'per·mit'],
    present: ['pres·ent', 'pre·sent', 'noun, adjective'],
    produce: ['prod·uce', 'pro·duce'],
    progress: ['prog·ress', 'pro·gress'],
    project: ['proj·ect', 'pro·ject'],
    protest: ['pro·test', 'pro·test'],
    rebel: ['reb·el', 're·bel'],
    record: ['rec·ord', 're·cord'],
    refund: ['re·fund', 're·fund'],
    reject: ['re·ject', 're·ject'],
    subject: ['sub·ject', 'sub·ject'],
    suspect: ['sus·pect', 'sus·pect'],
    transfer: ['trans·fer', 'trans·fer'],
    transport: ['trans·port', 'trans·port'],
    upset: ['up·set', 'up·set']
  };

  function isVowelSound(sound) {
    return DIPHTHONGS.includes(sound) || sound === 'ɪə' || SINGLE_VOWELS.includes(sound);
  }

  /** Characters that carry sound or stress, each with its place in the original string. */
  function readIpaChars(rawIpa) {
    // Optional sounds are skipped, except a vowel that carries its own syllable, as in /ˈɹɛs.t(ə).ɹ(ə)nt/
    const ipa = rawIpa.replace(/\(ə\)(?=[mnl](?![iɪeɛæaɑɒɔoʊuʌəɜɝɚ]))/g, ' ə ');
    const chars = [];
    let depth = 0;
    [...ipa.matchAll(/./gu)].forEach(({ 0: char, index }) => {
      if (char === '(') depth++;
      else if (char === ')') depth--;
      else if (/[ˈˌ.]/.test(char)) chars.push({ char, index });
      else if (char === 'ː' || char === '\u0329' || char === NO_SYLLABLE) chars.push({ char, index });
      else if (depth === 0 && /[a-zæðŋθɐ-ʒʤʧ]/.test(char)) chars.push({ char, index });
    });
    return chars;
  }

  /** A vowel that is no syllable of its own: the end of the vowel before it, as in /næɪ̯/, or else a glide. */
  function joinToNeighbour(sounds) {
    const last = sounds.at(-1);
    if (!last || !SINGLE_VOWELS.includes(last.sound)) return;
    const previous = sounds.at(-2);
    if (previous && isVowelSound(previous.sound)) {
      sounds.pop();
      previous.isLong = true;
    } else {
      last.sound = /[uʊoɔ]/.test(last.sound) ? 'w' : 'j';
    }
  }

  /** Split IPA into sounds; `mark` is the stress or syllable mark written just before the sound. */
  function parseIpa(ipa) {
    const chars = readIpaChars(ipa);
    const sounds = [];
    let mark = '';
    for (let i = 0; i < chars.length; i++) {
      const { char, index } = chars[i];
      if (/[ˈˌ.]/.test(char)) {
        mark = char;
        continue;
      }
      if (char === 'ː') {
        if (sounds.length > 0) sounds.at(-1).isLong = true;
        continue;
      }
      if (char === NO_SYLLABLE) {
        joinToNeighbour(sounds);
        continue;
      }
      if (char === '\u0329') {
        if (sounds.length === 0) continue;
        const consonant = sounds.pop();
        sounds.push({ sound: 'ə', mark: consonant.mark, index: consonant.index }, { ...consonant, mark: '' });
        continue;
      }
      const pair = char + (chars[i + 1]?.char || '');
      const isStressedIə = pair === 'ɪə' && [mark, sounds.at(-1)?.mark].includes('ˈ') && !isVowelSound(sounds.at(-1)?.sound || '');
      const isPair = DIPHTHONGS.includes(pair) || pair === 'tʃ' || pair === 'dʒ' || isStressedIə;
      const sound = isPair ? pair : SAME_SOUND[char] || char;
      if (isPair) i++;
      if (sound !== 'ʔ') {
        sounds.push({ sound, mark, index });
        mark = '';
      }
    }
    return addUnwrittenVowels(sounds);
  }

  // Dictionaries write "little" as /ˈlɪtl/ and "rhythm" as /ˈrɪðm/: the last sound is a syllable without a vowel sign
  function addUnwrittenVowels(sounds) {
    const last = sounds.at(-1);
    const previous = sounds.at(-2);
    if (!previous || isVowelSound(previous.sound)) return sounds;
    const isSyllable = last.sound === 'l' ? !/[lrwj]/.test(previous.sound) : last.sound === 'm' && /[ðz]/.test(previous.sound);
    if (!isSyllable) return sounds;
    return [...sounds.slice(0, -1), { sound: 'ə', mark: last.mark, index: last.index }, { ...last, mark: '' }];
  }

  // "fire" and "hour" are written with two vowel sounds but learners hear, and dictionaries split, one syllable
  function mergeFinalGlide(word, sounds) {
    if (!/(ire|yre|our)[ds]?$/.test(word)) return sounds;
    return sounds.map((item, i) => {
      const isGlide = /^(aɪ|aʊ)$/.test(sounds[i - 1]?.sound || '') && /[əɚɝ]/.test(item.sound);
      return isGlide ? { ...item, sound: 'r' } : item;
    });
  }

  function getVowelCost(sound, letters) {
    const withoutR = R_VOWELS.has(sound) ? letters.replace(/(?<=.)(rr|re|r)$/, '') : letters;
    if (/^[aeiouy]$/.test(withoutR) || COMMON_VOWEL_TEAMS.has(withoutR)) return withoutR.length > 1 ? 0.1 : 0;
    return /^[aeiouy]{2,3}$/.test(withoutR) ? RARE_SPELLING_COST : Infinity;
  }

  function listSpellings(sound, rest) {
    if (!isVowelSound(sound)) {
      // "sentence" is often written with an extra t sound that has no letter
      const unwritten = sound === 't' ? [{ length: 0, cost: RARE_SPELLING_COST }] : [];
      const written = (CONSONANT_SPELLINGS[sound] || [])
        .filter((letters) => rest.startsWith(letters))
        .map((letters) => ({ length: letters.length, cost: letters && letters !== 'ed' ? 0 : 0.2 }));
      return [...written, ...unwritten];
    }
    const spellings = [{ length: 0, cost: UNWRITTEN_VOWEL_COST }];
    for (let length = 1; length <= Math.min(5, rest.length); length++) {
      const cost = getVowelCost(sound, rest.slice(0, length));
      if (cost < Infinity) spellings.push({ length, cost });
    }
    return spellings;
  }

  /** Cheapest way to give every sound its letters. Returns the first letter of each sound, or null. */
  function alignLetters(word, sounds) {
    const memo = new Map();
    const solve = (soundIndex, letterIndex) => {
      const key = soundIndex * 100 + letterIndex;
      if (memo.has(key)) return memo.get(key);
      const rest = word.slice(letterIndex);
      let best = { cost: Infinity, starts: [] };
      if (soundIndex === sounds.length && !rest) best = { cost: 0, starts: [] };
      if (rest) {
        const next = solve(soundIndex, letterIndex + 1);
        const cost = next.cost + (rest[0] === 'e' ? SILENT_E_COST : SILENT_LETTER_COST);
        if (cost < best.cost) best = { cost, starts: next.starts };
      }
      if (soundIndex < sounds.length) {
        const isSharedX = word[letterIndex - 1] === 'x' && /[sz]/.test(sounds[soundIndex].sound);
        const spellings = listSpellings(sounds[soundIndex].sound, rest);
        if (isSharedX) spellings.push({ length: 0, cost: 0 });
        for (const { length, cost: spellingCost } of spellings) {
          const next = solve(soundIndex + 1, letterIndex + length);
          const cost = next.cost + spellingCost;
          if (cost < best.cost) best = { cost, starts: [letterIndex, ...next.starts] };
        }
      }
      memo.set(key, best);
      return best;
    };
    const { cost, starts } = solve(0, 0);
    return cost <= sounds.length * MAX_COST_PER_SOUND ? starts : null;
  }

  /** Index of the first sound of the syllable that holds `vowelIndex`. */
  function findSyllableStart(sounds, previousVowelIndex, vowelIndex, isPreviousStressed) {
    const { mark: vowelMark } = sounds[vowelIndex];
    const first = previousVowelIndex + 1;
    for (let i = first; i < vowelIndex; i++) {
      if (sounds[i].mark) return i;
    }
    if (first === vowelIndex) return vowelIndex;

    const names = sounds.slice(first, vowelIndex).map(({ sound }) => sound);
    let size = names.at(-1) === 'ŋ' ? 0 : 1;
    if (names.length > 1 && LEGAL_ONSETS.has(names.slice(-2).join(''))) size = 2;
    // Some sources write the mark right before the vowel, so un·der·STAND has to regain its s
    const isStressedCluster = vowelMark === 'ˈ' && /^[ptk]$/.test(names.at(-size)) && names.at(-size - 1) === 's';
    if (isStressedCluster) size++;
    // A stressed short vowel keeps the next consonant: de·VEL·op, not de·VE·lop
    const previousVowel = sounds[previousVowelIndex];
    const isShort = LAX_VOWELS.has(previousVowel.sound) && !previousVowel.isLong;
    if (isPreviousStressed && isShort && size === names.length) size--;
    return vowelIndex - size;
  }

  function isDoubledConsonant(word, index) {
    return word[index] === word[index + 1] && /[^aeiouy]/.test(word[index] || '');
  }

  // Doubled letters are shared by both syllables: hap·py, at·tend
  function adjustCut(word, cut) {
    if (isDoubledConsonant(word, cut) || word.startsWith('cq', cut)) return cut + 1;
    return isDoubledConsonant(word, cut - 2) ? cut - 1 : cut;
  }

  // Keep the base word whole: want·ed, interest·ing. "-thing" and "-ling" are not endings added to a base
  function findEndingCut(word) {
    if (/[aeiouy].*[td]ed$/.test(word)) return adjustCut(word, word.length - 2);
    const hasIngEnding = /[aeiouy].*ing$/.test(word) && !/(th|[^aeiouyl]l)ing$/.test(word);
    return hasIngEnding ? adjustCut(word, word.length - 3) : 0;
  }

  function splitSpelling(word, sounds, syllableStarts) {
    const letterStarts = alignLetters(word, sounds);
    if (!letterStarts) return null;
    const cuts = syllableStarts.slice(1).map((soundIndex) => {
      const previousSound = soundIndex - 1;
      const isSoftI = /[ʃʒ]/.test(sounds[previousSound].sound) && word[letterStarts[soundIndex] - 1] === 'i';
      return adjustCut(word, letterStarts[isSoftI ? previousSound : soundIndex]);
    });
    const endingCut = findEndingCut(word);
    if (endingCut && letterStarts[syllableStarts.at(-1)] <= endingCut && cuts.at(-1) >= endingCut - 2) {
      cuts[cuts.length - 1] = endingCut;
    }
    const syllables = [0, ...cuts].map((start, i) => word.slice(start, cuts[i] ?? word.length));
    return syllables.every((syllable) => /[aeiouy]|[lm]e?$/.test(syllable)) ? syllables : null;
  }

  /**
   * Find the stressed syllable of an English word.
   * `syllables` is null when the spelling cannot be split safely; `ipaRange` still marks the stressed sounds.
   */
  function analyzeWordStress(word, ipa) {
    const letters = String(word || '').toLowerCase();
    const firstIpa = String(ipa || '').split(/[,;~]/)[0];
    if (!/^[a-z]{2,40}$/.test(letters) || firstIpa.split('ˈ').length !== 2) return null;

    const sounds = mergeFinalGlide(letters, parseIpa(firstIpa));
    const vowelIndexes = sounds.flatMap(({ sound }, i) => (isVowelSound(sound) ? [i] : []));
    if (vowelIndexes.length < 2) return null;

    const markIndex = sounds.findIndex(({ mark }) => mark === 'ˈ');
    const stressedIndex = vowelIndexes.findIndex((vowelIndex) => vowelIndex >= markIndex);
    if (markIndex === -1 || stressedIndex === -1) return null;

    const syllableStarts = vowelIndexes.map((vowelIndex, i) =>
      i === 0 ? 0 : findSyllableStart(sounds, vowelIndexes[i - 1], vowelIndex, i - 1 === stressedIndex)
    );
    const nextStart = syllableStarts[stressedIndex + 1];
    return {
      syllables: splitSpelling(letters, sounds, syllableStarts),
      stressedIndex,
      syllableCount: vowelIndexes.length,
      ipaRange: [firstIpa.indexOf('ˈ'), nextStart === undefined ? firstIpa.length : sounds[nextStart].index]
    };
  }

  function getStressPair(word) {
    const letters = String(word || '').toLowerCase();
    const pair = Object.hasOwn(STRESS_PAIRS, letters) ? STRESS_PAIRS[letters] : null;
    if (!pair) return null;
    const [first, second, firstLabel = NOUN] = pair;
    return [
      { label: firstLabel, syllables: first.split('·'), stressedIndex: 0 },
      { label: VERB, syllables: second.split('·'), stressedIndex: 1 }
    ];
  }

  function createSpan(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  }

  function createSyllableRow({ label = '', syllables, stressedIndex }) {
    const row = document.createElement('div');
    if (label) row.append(createSpan('stress-label', label), ' ');
    syllables.forEach((syllable, i) => {
      const isStressed = i === stressedIndex;
      if (i > 0) row.append(' · ');
      row.append(isStressed ? createSpan('stress-on', syllable.toUpperCase()) : syllable);
    });
    return row;
  }

  function createIpaRow(ipa, [start, end]) {
    const row = document.createElement('div');
    row.append(ipa.slice(0, start), createSpan('stress-on', ipa.slice(start, end)), ipa.slice(end));
    return row;
  }

  /** Stress lines for a lookup card, or null when there is nothing certain to show. */
  function createStressElement(word, ipa) {
    // Pronunciation is only looked up for English, and these pairs are English too
    const pair = ipa ? getStressPair(word) : null;
    const stress = pair ? null : analyzeWordStress(word, ipa);
    if (!pair && !stress) return null;

    const el = document.createElement('div');
    el.className = 'stress';
    if (pair) {
      el.append(...pair.map(createSyllableRow));
      return el;
    }
    el.append(
      stress.syllables ? createSyllableRow(stress) : createIpaRow(ipa, stress.ipaRange),
      createSpan('stress-note', globalThis.DSL_LANGUAGE.translate('Stress: syllable {position} of {count}', {
        position: stress.stressedIndex + 1,
        count: stress.syllableCount
      }))
    );
    return el;
  }

  const api = { analyzeWordStress, getStressPair, createStressElement };

  if (typeof globalThis !== 'undefined') {
    globalThis.DSL_WORD_STRESS = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
