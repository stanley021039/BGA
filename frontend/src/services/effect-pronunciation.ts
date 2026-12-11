import mandarin from './mandarin-readings.json';

// Each sound maps to every character sharing that pronunciation. Characters
// can belong to more than one group when both local readings are recorded.
const readings = new Map<string, string[]>();
for (const [sound, characters] of Object.entries(mandarin)) {
  for (const character of characters) {
    const names = readings.get(character);
    if (names) names.push(sound);
    else readings.set(character, [sound]);
  }
}

export function includesPronunciation(label: string, query: string) {
  const letters = [...label];
  const keywords = [...query];
  for (let offset = 0; offset <= letters.length - keywords.length; offset++) {
    const match = keywords.every((key, index) => {
      const letter = letters[offset + index];
      if (key === letter) return true;
      const sounds = readings.get(letter);
      return sounds?.some((sound) => readings.get(key)?.includes(sound)) ?? false;
    });
    if (match) return true;
  }
  return false;
}
