import { VOICE_SCENARIOS } from "@voice-line/config/demoVoices.js";

const SPEAKER = {
  ...VOICE_SCENARIOS.calm,
  baseHz: 150,
  loudness: 0.5,
  pitchVariationSemitones: 0.5,
  pauseAfterPhraseSeconds: 0.5,
  pitchContour: (progress) => 1 - 2 * progress,
};

const voice = (changes) => ({ voice: { ...SPEAKER, ...changes } });

const words = (en, cs) => ({ en, cs });

const syllables = (en, cs) => ({ en, cs });

function heldFor(milliseconds, test) {
  let since = null;
  return (frame) => {
    if (!test(frame)) {
      since = null;
      return false;
    }
    since ??= frame.now;
    return frame.now - since >= milliseconds;
  };
}

function pauseInsideSpeech(minimumPauseMs) {
  let hasSpoken = false;
  let silentSince = null;
  let pauseWasLong = false;
  return (frame) => {
    const isActive = frame.features.form.isActive;
    if (isActive) {
      if (pauseWasLong && hasSpoken) return true;
      hasSpoken = true;
      silentSince = null;
      return false;
    }
    if (!hasSpoken) return false;
    silentSince ??= frame.now;
    if (frame.now - silentSince >= minimumPauseMs) pauseWasLong = true;
    return false;
  };
}

export const LESSONS = [
  {
    id: "reading",
    number: 0,
    title: words("Reading the line", "Čtení grafu"),
    element: words("the whole graph", "celý graf"),
    focus: words("the dot at the right edge", "tečku na pravém okraji"),
    look: words("The line moves from right to left like a ticker. The dot on the right is now; everything to its left already happened. A gap in the line is silence.", "Graf ubíhá zprava doleva jako běžící text. Tečka vpravo je „teď“, všechno nalevo od ní už proběhlo. Mezera v čáře znamená ticho."),
    sentence: words("", ""),
    a: { label: words("Short sentence", "Krátká věta"), sentence: words("Hi", "Ahoj"), clip: (language) => voice({ syllablesPerWord: syllables([1], [2])[language] }) },
    b: { label: words("Long sentence", "Dlouhá věta"), sentence: words("Good morning, how are you today", "Dobré ráno, jak se dnes máš"), clip: (language) => voice({ syllablesPerWord: syllables([2, 2, 1, 1, 1, 2], [2, 2, 1, 1, 1, 1])[language] }) },
    question: words("Short or long?", "Krátká, nebo dlouhá?"),
    explain: { a: words("One short burst of line.", "Jeden krátký úsek čáry."), b: words("A long line with several bumps, one per syllable.", "Dlouhá čára s několika hrbolky, na každou slabiku jeden.") },
    practice: {
      text: words("Say anything, or point the camera at someone talking. Watch new line appear at the dot and slide left.", "Řekněte cokoli, nebo namiřte kameru na někoho, kdo mluví. Sledujte, jak u tečky přibývá čára a ubíhá doleva."),
      check: heldFor(800, (frame) => frame.features.form.isActive),
    },
  },
  {
    id: "pitch",
    number: 1,
    title: words("Pitch & melody", "Výška a melodie"),
    element: words("pitch", "výšku hlasu"),
    focus: words("how high the line is, and where its end points", "výšku čáry a směr, kterým míří její konec"),
    look: words("A higher voice draws a higher line. A question usually ends going up; a statement ends going down. In Czech a yes/no question can differ from a statement only by this melody.", "Čím vyšší hlas, tím výš vede čára. Otázka na konci obvykle stoupá, oznamovací věta klesá. V češtině se otázka typu ano/ne od oznamovací věty často liší jen touto melodií: „Přijdeš zítra.“ × „Přijdeš zítra?“"),
    sentence: words("You're coming tomorrow", "Přijdeš zítra"),
    a: {
      label: words("Statement", "Oznamovací věta"),
      clip: (language) => voice({ syllablesPerWord: syllables([1, 2, 3], [2, 2])[language], pitchContour: (progress) => 2 - 3 * progress, lastSyllableGlideSemitones: -5 }),
    },
    b: {
      label: words("Question", "Otázka"),
      clip: (language) => voice({ syllablesPerWord: syllables([1, 2, 3], [2, 2])[language], pitchContour: () => 0, lastSyllableGlideSemitones: 9 }),
    },
    question: words("Statement or question?", "Oznamovací věta, nebo otázka?"),
    explain: { a: words("The end of the line drops: it sounds finished.", "Konec čáry klesá: zní to jako hotová věta."), b: words("The end of the line climbs: it sounds like a question.", "Konec čáry stoupá: zní to jako otázka.") },
    practice: {
      text: words("Ask someone to say a sentence as a question. Watch the end of the line go up.", "Požádejte někoho, ať řekne nějakou větu jako otázku. Sledujte, jak konec čáry stoupá."),
      phraseEnd: (text) => text.startsWith("↗"),
    },
  },
  {
    id: "rhythm",
    number: 2,
    title: words("Rhythm & tempo", "Rytmus a tempo"),
    element: words("rhythm", "rytmus"),
    focus: words("the beat marks at the bottom and how fast the line scrolls", "značky úderů dole a rychlost, jakou čára ubíhá"),
    look: words("Every syllable leaves a small mark at the bottom. Fast speech packs the marks close together and makes the line scroll faster.", "Každá slabika nechá dole malou značku. Při rychlé řeči jsou značky natěsno vedle sebe a čára ubíhá rychleji."),
    sentence: words("I will call you later", "Zavolám ti později"),
    a: { label: words("Slow", "Pomalu"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 2], [3, 1, 3])[language], syllableSeconds: 0.34, wordGapSeconds: 0.22 }) },
    b: { label: words("Fast", "Rychle"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 2], [3, 1, 3])[language], syllableSeconds: 0.11, wordGapSeconds: 0.03 }) },
    question: words("Slow or fast?", "Pomalu, nebo rychle?"),
    explain: { a: words("Marks far apart, the line scrolls calmly.", "Značky daleko od sebe, čára ubíhá klidně."), b: words("Marks crowded together, the line rushes.", "Značky natěsno u sebe, čára spěchá.") },
    practice: {
      text: words("Count from one to ten quickly. Watch the beat marks crowd together.", "Rychle napočítejte do deseti. Sledujte, jak se značky úderů zhušťují."),
      check: heldFor(600, (frame) => frame.features.rhythm.syllableRate >= 4.5),
    },
  },
  {
    id: "dynamics",
    number: 3,
    title: words("Dynamics", "Dynamika"),
    element: words("dynamics", "hlasitost"),
    focus: words("how thick the line is", "tloušťku čáry"),
    look: words("Loudness is thickness. A whisper draws a thin thread, a shout a thick band. A stressed word makes the line swell for a moment.", "Hlasitost poznáte podle tloušťky. Šepot nakreslí tenkou nitku, křik široký pruh. Zdůrazněné slovo čáru na chvíli rozšíří."),
    sentence: words("Please close the door", "Zavři prosím dveře"),
    a: { label: words("Quiet", "Potichu"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1], [2, 2, 2])[language], loudness: 0.1, breathiness: 0.45 }) },
    b: { label: words("Loud", "Nahlas"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1], [2, 2, 2])[language], loudness: 0.95, harshness: 0.15 }) },
    question: words("Quiet or loud?", "Potichu, nebo nahlas?"),
    explain: { a: words("A thin line: the voice is quiet.", "Tenká čára: mluví se potichu."), b: words("A thick band: the voice is loud.", "Široký pruh: mluví se nahlas.") },
    practice: {
      text: words("Say something quietly, then loudly. Watch the line get thicker.", "Řekněte něco potichu a pak nahlas. Sledujte, jak čára tloustne."),
      check: heldFor(250, (frame) => frame.features.form.isActive && frame.features.dynamics.db > -22),
    },
  },
  {
    id: "timbre",
    number: 4,
    title: words("Timbre", "Barva hlasu"),
    element: words("timbre", "barvu hlasu"),
    focus: words("the edges of the line", "okraje čáry"),
    look: words("Timbre is the colour of a voice, what makes two people sound different. A bright, harsh voice gives the line jagged edges; a soft, warm voice keeps them smooth.", "Barva hlasu je to, čím se liší dva lidé, i když říkají totéž stejně nahlas. Jasný, drsný hlas dělá okraje čáry zubaté, měkký a teplý hlas je nechá hladké."),
    sentence: words("Where is the station", "Kde je nádraží"),
    a: { label: words("Smooth voice", "Měkký hlas"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 2], [1, 1, 3])[language], toneCutoffHz: 1600, harshness: 0 }) },
    b: { label: words("Harsh voice", "Drsný hlas"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 2], [1, 1, 3])[language], toneCutoffHz: 6500, harshness: 0.6 }) },
    question: words("Smooth or harsh?", "Měkký, nebo drsný?"),
    explain: { a: words("Smooth, clean edges.", "Hladké, čisté okraje."), b: words("Jagged, spiky edges.", "Zubaté, ostré okraje.") },
    practice: {
      text: words("Compare two people's voices, or say something softly and then sharply. Did the edges change?", "Porovnejte hlasy dvou lidí, nebo řekněte něco jemně a pak ostře. Změnily se okraje?"),
    },
  },
  {
    id: "harmony",
    number: 5,
    title: words("Clarity", "Čistota"),
    element: words("harmony", "čistotu hlasu"),
    focus: words("the bright core and the soft glow around the line", "lesklý střed čáry a měkkou záři kolem ní"),
    look: words("A clear voice has a bright, glossy core. A breathy or hoarse voice spreads into a soft glow, as if the line were blurred.", "Čistý hlas má jasný, lesklý střed. Zastřený nebo chraplavý hlas se rozpíjí do měkké záře, jako by byla čára rozmazaná."),
    sentence: words("It is getting late", "Už je pozdě"),
    a: { label: words("Clear voice", "Čistý hlas"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 2, 1], [1, 1, 2])[language], breathiness: 0.02 }) },
    b: { label: words("Breathy voice", "Zastřený hlas"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 2, 1], [1, 1, 2])[language], breathiness: 0.95, loudness: 0.32 }) },
    question: words("Clear or breathy?", "Čistý, nebo zastřený?"),
    explain: { a: words("A sharp, glossy core.", "Ostrý, lesklý střed."), b: words("A soft, blurry glow.", "Měkká, rozmazaná záře.") },
    practice: {
      text: words("Say something normally, then in a breathy whisper. Did the line start to glow?", "Řekněte něco normálně a pak šeptem. Začala čára zářit?"),
    },
  },
  {
    id: "articulation",
    number: 6,
    title: words("Articulation", "Artikulace"),
    element: words("articulation", "artikulaci"),
    focus: words("the marks where each syllable starts", "značky na začátku každé slabiky"),
    look: words("How a sound starts. A sharp start (p, t, k, a clap) makes an orange spike and an orange ▲ mark. A soft start (m, n, l, a hum) makes a round ● mark.", "Jde o to, jak zvuk začíná. Ostrý začátek (p, t, k, tlesknutí) udělá oranžový hrot a oranžovou značku ▲. Měkký začátek (m, n, l, broukání) udělá kulatou značku ●."),
    sentence: words("Put it on the table", "Polož to na stůl"),
    a: { label: words("Soft starts", "Měkké začátky"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 2], [2, 1, 1, 1])[language], attackSeconds: 0.14 }) },
    b: { label: words("Sharp starts", "Ostré začátky"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 2], [2, 1, 1, 1])[language], attackSeconds: 0.004, harshness: 0.1 }) },
    question: words("Soft or sharp?", "Měkké, nebo ostré začátky?"),
    explain: { a: words("Round ● marks: the syllables fade in.", "Kulaté značky ●: slabiky pozvolna nabíhají."), b: words("Orange spikes and ▲ marks: the syllables snap in.", "Oranžové hroty a značky ▲: slabiky naskočí naráz.") },
    practice: {
      text: words("Clap your hands or say “pa-ta-ka”. Watch for the spikes.", "Tleskněte, nebo řekněte „pa-ta-ka“. Sledujte oranžové hroty."),
      check: (frame) => frame.features.rhythm.onset && frame.features.articulation.attackTimeMs != null && frame.features.articulation.attackTimeMs < 30,
    },
  },
  {
    id: "texture",
    number: 7,
    title: words("Texture", "Textura"),
    element: words("texture", "texturu"),
    focus: words("the grain in the background", "zrnění v pozadí"),
    look: words("Texture is the room around the voice. A quiet room leaves the background clean; a busy café or a street fills it with grain.", "Textura ukazuje prostředí kolem hlasu. V tiché místnosti zůstane pozadí čisté, rušná kavárna nebo ulice ho zaplní zrněním."),
    sentence: words("Can you hear me", "Slyšíš mě"),
    a: { label: words("Quiet room", "Tichá místnost"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1], [2, 1])[language] }) },
    b: { label: words("Noisy place", "Hlučné místo"), clip: (language) => ({ ...voice({ syllablesPerWord: syllables([1, 1, 1, 1], [2, 1])[language] }), roomNoise: true }) },
    question: words("Quiet room or noisy place?", "Tichá místnost, nebo hlučné místo?"),
    explain: { a: words("A clean background.", "Čisté pozadí."), b: words("Grain all over the background.", "Zrnění po celém pozadí.") },
    practice: {
      text: words("Point the phone at something noisy: a fan, a tap, traffic. Watch the grain fill the background.", "Namiřte telefon na něco hlučného: větrák, tekoucí vodu, dopravu. Sledujte, jak zrnění zaplní pozadí."),
      check: heldFor(1000, (frame) => frame.roomNoise > 0.35),
    },
  },
  {
    id: "form",
    number: 8,
    title: words("Form", "Forma"),
    element: words("form", "formu"),
    focus: words("the gaps and their length labels", "mezery v čáře a čísla pod nimi"),
    look: words("Form is how speech is cut into pieces. Pauses leave gaps with their length written under them. Long pauses in the middle of a sentence often mean hesitation.", "Forma je to, jak se řeč dělí na části. Pauzy nechávají v čáře mezery a pod každou je napsané, jak dlouho trvala. Dlouhé pauzy uprostřed věty často znamenají váhání."),
    sentence: words("I think we should wait", "Myslím, že bychom měli počkat"),
    a: { label: words("Fluent", "Plynule"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 1], [2, 1, 2, 2, 2])[language], wordGapSeconds: 0.05 }) },
    b: { label: words("Hesitating", "S váháním"), clip: (language) => voice({ syllablesPerWord: syllables([1, 1, 1, 1, 1], [2, 1, 2, 2, 2])[language], wordGapSeconds: 0.75, syllableSeconds: 0.26 }) },
    question: words("Fluent or hesitating?", "Plynule, nebo s váháním?"),
    explain: { a: words("One unbroken line.", "Jedna nepřerušená čára."), b: words("The line breaks into pieces with long gaps.", "Čára se rozpadá na kousky s dlouhými mezerami.") },
    practice: {
      text: words("Say a sentence with a long pause in the middle. Watch the gap and its length label.", "Řekněte větu s dlouhou pauzou uprostřed. Sledujte mezeru a číslo pod ní."),
      check: pauseInsideSpeech(900),
    },
  },
  {
    id: "tension",
    number: 9,
    title: words("Tension", "Napětí"),
    element: words("tension", "napětí"),
    focus: words("the colour of the line", "barvu čáry"),
    look: words("The colour shows how tense or relaxed the voice is: grey and white when relaxed, orange when tense. It helps tell loud and happy from loud and angry.", "Barva ukazuje, jak napjatě, nebo uvolněně hlas zní: uvolněný hlas je šedý až bílý, napjatý oranžový. Pomáhá rozeznat hlasitou radost od hlasitého vzteku."),
    sentence: words("I told you already", "Už jsem ti to říkal"),
    a: { label: words("Relaxed", "Uvolněně"), clip: (language) => ({ voice: { ...VOICE_SCENARIOS.calm, pauseAfterPhraseSeconds: 0.5, syllablesPerWord: syllables([1, 1, 1, 3], [1, 1, 1, 1, 3])[language] } }) },
    b: { label: words("Tense", "Napjatě"), clip: (language) => ({ voice: { ...VOICE_SCENARIOS.angry, pauseAfterPhraseSeconds: 0.5, syllablesPerWord: syllables([1, 1, 1, 3], [1, 1, 1, 1, 3])[language] } }) },
    question: words("Relaxed or tense?", "Uvolněně, nebo napjatě?"),
    explain: { a: words("Grey and white: a relaxed voice.", "Šedá a bílá: uvolněný hlas."), b: words("Orange: a pushed, tense voice.", "Oranžová: tlačený, napjatý hlas.") },
    practice: {
      text: words("Say the same sentence calmly, then as if you were annoyed. Did the line turn orange?", "Řekněte stejnou větu klidně a pak naštvaně. Zbarvila se čára do oranžova?"),
      check: heldFor(400, (frame) => frame.features.form.isActive && frame.visual.tension > 0.7),
    },
  },
  {
    id: "source",
    number: 10,
    title: words("Speech or music", "Řeč, nebo hudba"),
    element: words("the whole graph", "celý graf"),
    focus: words("the beat marks at the bottom", "značky úderů dole"),
    look: words("Music keeps a steady beat, so its marks line up evenly and the line rarely breaks. Speech has an uneven rhythm with pauses between words.", "Hudba drží pravidelný rytmus, takže její značky jsou od sebe stejně daleko a čára se skoro nepřeruší. Řeč má nepravidelný rytmus a mezi slovy pauzy."),
    sentence: words("", ""),
    a: { label: words("Speech", "Řeč"), sentence: words("We can meet after lunch", "Můžeme se sejít po obědě"), clip: (language) => voice({ syllablesPerWord: syllables([2, 1, 2, 1, 3], [2, 2, 1, 3])[language] }) },
    b: { label: words("Music", "Hudba"), clip: () => ({ music: true }) },
    question: words("Speech or music?", "Řeč, nebo hudba?"),
    explain: { a: words("Uneven marks, pauses between words.", "Nepravidelné značky, pauzy mezi slovy."), b: words("Evenly spaced marks, no pauses.", "Rovnoměrně rozmístěné značky, žádné pauzy.") },
    practice: {
      text: words("Play some music near the phone. Watch the beat marks line up.", "Pusťte poblíž telefonu hudbu. Sledujte, jak se značky úderů seřadí pravidelně za sebou."),
      check: heldFor(2000, (frame) => frame.features.source === "music"),
    },
  },
];

export const findLesson = (id) => LESSONS.find((lesson) => lesson.id === id);

