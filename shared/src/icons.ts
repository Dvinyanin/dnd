export type Icon = { id: string; name: string };

export type IconGroup = { name: string; icons: Icon[] };

export const iconGroups: IconGroup[] = [
  {
    name: 'Классы',
    icons: [
      {
        id: 'barbarian',
        name: 'Варвар',
      },
      {
        id: 'lyre',
        name: 'Бард',
      },
      {
        id: 'holy-symbol',
        name: 'Жрец',
      },
      {
        id: 'holy-oak',
        name: 'Друид',
      },
      {
        id: 'black-knight-helm',
        name: 'Воин',
      },
      {
        id: 'fist',
        name: 'Монах',
      },
      {
        id: 'templar-shield',
        name: 'Паладин',
      },
      {
        id: 'bowman',
        name: 'Следопыт',
      },
      {
        id: 'cloak-dagger',
        name: 'Плут',
      },
      {
        id: 'fire-spell-cast',
        name: 'Чародей',
      },
      {
        id: 'warlock-eye',
        name: 'Колдун',
      },
      {
        id: 'wizard-face',
        name: 'Волшебник',
      },
      {
        id: 'gear-hammer',
        name: 'Изобретатель',
      },
    ],
  },
  {
    name: 'НПС',
    icons: [
      {
        id: 'person',
        name: 'Житель',
      },
      {
        id: 'farmer',
        name: 'Крестьянин',
      },
      {
        id: 'swap-bag',
        name: 'Торговец',
      },
      {
        id: 'beer-stein',
        name: 'Трактирщик',
      },
      {
        id: 'cook',
        name: 'Повар',
      },
      {
        id: 'blacksmith',
        name: 'Кузнец',
      },
      {
        id: 'guards',
        name: 'Стражник',
      },
      {
        id: 'visored-helm',
        name: 'Рыцарь',
      },
      {
        id: 'mounted-knight',
        name: 'Всадник',
      },
      {
        id: 'swordman',
        name: 'Боец',
      },
      {
        id: 'swordwoman',
        name: 'Воительница',
      },
      {
        id: 'spartan-helmet',
        name: 'Гладиатор',
      },
      {
        id: 'archer',
        name: 'Лучник',
      },
      {
        id: 'sun-priest',
        name: 'Священник',
      },
      {
        id: 'nun-face',
        name: 'Монахиня',
      },
      {
        id: 'monk-face',
        name: 'Послушник',
      },
      {
        id: 'caduceus',
        name: 'Лекарь',
      },
      {
        id: 'spell-book',
        name: 'Учёный',
      },
      {
        id: 'mad-scientist',
        name: 'Алхимик',
      },
      {
        id: 'wizard-staff',
        name: 'Маг',
      },
      {
        id: 'public-speaker',
        name: 'Оратор',
      },
      {
        id: 'king',
        name: 'Король',
      },
      {
        id: 'queen-crown',
        name: 'Знать',
      },
      {
        id: 'pirate-captain',
        name: 'Капитан пиратов',
      },
      {
        id: 'ship-wheel',
        name: 'Моряк',
      },
      {
        id: 'bandit',
        name: 'Бандит',
      },
      {
        id: 'robber-mask',
        name: 'Громила',
      },
      {
        id: 'hooded-assassin',
        name: 'Убийца',
      },
      {
        id: 'ninja-head',
        name: 'Лазутчик',
      },
      {
        id: 'cultist',
        name: 'Культист',
      },
      {
        id: 'hood',
        name: 'Незнакомец',
      },
      {
        id: 'executioner-hood',
        name: 'Палач',
      },
      {
        id: 'baby-face',
        name: 'Ребёнок',
      },
    ],
  },
  {
    name: 'Народы',
    icons: [
      {
        id: 'woman-elf-face',
        name: 'Эльф',
      },
      {
        id: 'elf-helmet',
        name: 'Эльф-воин',
      },
      {
        id: 'dwarf-face',
        name: 'Дварф',
      },
      {
        id: 'viking-head',
        name: 'Северянин',
      },
      {
        id: 'goblin-head',
        name: 'Гоблин',
      },
      {
        id: 'goblin',
        name: 'Кобольд',
      },
      {
        id: 'orc-head',
        name: 'Орк',
      },
      {
        id: 'lizardman',
        name: 'Ящеролюд',
      },
      {
        id: 'fish-monster',
        name: 'Рыболюд',
      },
      {
        id: 'mermaid',
        name: 'Русалка',
      },
      {
        id: 'kenku-head',
        name: 'Кенку',
      },
      {
        id: 'tribal-mask',
        name: 'Дикарь',
      },
      {
        id: 'spear-feather',
        name: 'Копьё племени',
      },
      {
        id: 'werewolf',
        name: 'Оборотень',
      },
    ],
  },
  {
    name: 'Звери',
    icons: [
      {
        id: 'wolf-head',
        name: 'Волк',
      },
      {
        id: 'direwolf',
        name: 'Лютый волк',
      },
      {
        id: 'sitting-dog',
        name: 'Собака',
      },
      {
        id: 'hound',
        name: 'Гончая',
      },
      {
        id: 'fox-head',
        name: 'Лиса',
      },
      {
        id: 'hyena-head',
        name: 'Гиена',
      },
      {
        id: 'bear-head',
        name: 'Медведь',
      },
      {
        id: 'polar-bear',
        name: 'Белый медведь',
      },
      {
        id: 'boar',
        name: 'Кабан',
      },
      {
        id: 'badger',
        name: 'Барсук',
      },
      {
        id: 'rat',
        name: 'Крыса',
      },
      {
        id: 'bat',
        name: 'Летучая мышь',
      },
      {
        id: 'cat',
        name: 'Кошка',
      },
      {
        id: 'lion',
        name: 'Лев',
      },
      {
        id: 'tiger-head',
        name: 'Тигр',
      },
      {
        id: 'saber-toothed-cat-head',
        name: 'Саблезубый тигр',
      },
      {
        id: 'horse-head',
        name: 'Лошадь',
      },
      {
        id: 'camel',
        name: 'Верблюд',
      },
      {
        id: 'deer',
        name: 'Олень',
      },
      {
        id: 'goat',
        name: 'Козёл',
      },
      {
        id: 'elephant',
        name: 'Слон',
      },
      {
        id: 'mammoth',
        name: 'Мамонт',
      },
      {
        id: 'rhinoceros-horn',
        name: 'Носорог',
      },
      {
        id: 'gorilla',
        name: 'Горилла',
      },
      {
        id: 'monkey',
        name: 'Обезьяна',
      },
      {
        id: 'eagle-head',
        name: 'Орёл',
      },
      {
        id: 'hawk-emblem',
        name: 'Ястреб',
      },
      {
        id: 'owl',
        name: 'Сова',
      },
      {
        id: 'raven',
        name: 'Ворон',
      },
      {
        id: 'vulture',
        name: 'Стервятник',
      },
      {
        id: 'snake',
        name: 'Змея',
      },
      {
        id: 'cobra',
        name: 'Кобра',
      },
      {
        id: 'gecko',
        name: 'Ящерица',
      },
      {
        id: 'croc-jaws',
        name: 'Крокодил',
      },
      {
        id: 'frog',
        name: 'Лягушка',
      },
      {
        id: 'turtle',
        name: 'Черепаха',
      },
      {
        id: 'spider-alt',
        name: 'Паук',
      },
      {
        id: 'scorpion',
        name: 'Скорпион',
      },
      {
        id: 'centipede',
        name: 'Многоножка',
      },
      {
        id: 'scarab-beetle',
        name: 'Жук',
      },
      {
        id: 'wasp-sting',
        name: 'Оса',
      },
      {
        id: 'crab',
        name: 'Краб',
      },
      {
        id: 'octopus',
        name: 'Осьминог',
      },
      {
        id: 'giant-squid',
        name: 'Кальмар',
      },
      {
        id: 'shark-jaws',
        name: 'Акула',
      },
      {
        id: 'piranha',
        name: 'Пиранья',
      },
      {
        id: 'sperm-whale',
        name: 'Кит',
      },
      {
        id: 'seahorse',
        name: 'Морской конёк',
      },
      {
        id: 'dinosaur-rex',
        name: 'Тираннозавр',
      },
      {
        id: 'triceratops-head',
        name: 'Трицератопс',
      },
      {
        id: 'plesiosaurus',
        name: 'Плезиозавр',
      },
      {
        id: 'velociraptor',
        name: 'Раптор',
      },
    ],
  },
  {
    name: 'Чудовища',
    icons: [
      {
        id: 'dragon-head',
        name: 'Дракон',
      },
      {
        id: 'spiked-dragon-head',
        name: 'Шипастый дракон',
      },
      {
        id: 'wyvern',
        name: 'Виверна',
      },
      {
        id: 'sea-dragon',
        name: 'Змей',
      },
      {
        id: 'hydra',
        name: 'Гидра',
      },
      {
        id: 'griffin-symbol',
        name: 'Грифон',
      },
      {
        id: 'pegasus',
        name: 'Пегас',
      },
      {
        id: 'unicorn',
        name: 'Единорог',
      },
      {
        id: 'harpy',
        name: 'Гарпия',
      },
      {
        id: 'minotaur',
        name: 'Минотавр',
      },
      {
        id: 'centaur',
        name: 'Кентавр',
      },
      {
        id: 'medusa-head',
        name: 'Медуза',
      },
      {
        id: 'greek-sphinx',
        name: 'Сфинкс',
      },
      {
        id: 'giant',
        name: 'Великан',
      },
      {
        id: 'ogre',
        name: 'Огр',
      },
      {
        id: 'troll',
        name: 'Тролль',
      },
      {
        id: 'cyclops',
        name: 'Циклоп',
      },
      {
        id: 'oni',
        name: 'Они',
      },
      {
        id: 'mimic-chest',
        name: 'Мимик',
      },
      {
        id: 'behold',
        name: 'Глазастый шар',
      },
      {
        id: 'eyestalk',
        name: 'Глаз на стебле',
      },
      {
        id: 'brain-tentacle',
        name: 'Щупальца разума',
      },
      {
        id: 'kraken-tentacle',
        name: 'Кракен',
      },
      {
        id: 'worm-mouth',
        name: 'Червь',
      },
      {
        id: 'insect-jaws',
        name: 'Жвалы',
      },
      {
        id: 'long-legged-spider',
        name: 'Фазовый паук',
      },
      {
        id: 'beast-eye',
        name: 'Чудовище',
      },
    ],
  },
  {
    name: 'Нежить',
    icons: [
      {
        id: 'skeleton',
        name: 'Скелет',
      },
      {
        id: 'death-skull',
        name: 'Череп',
      },
      {
        id: 'raise-zombie',
        name: 'Зомби',
      },
      {
        id: 'shambling-zombie',
        name: 'Ходячий мертвец',
      },
      {
        id: 'ghost',
        name: 'Призрак',
      },
      {
        id: 'spectre',
        name: 'Дух',
      },
      {
        id: 'grim-reaper',
        name: 'Жнец',
      },
      {
        id: 'vampire-dracula',
        name: 'Вампир',
      },
      {
        id: 'mummy-head',
        name: 'Мумия',
      },
      {
        id: 'crowned-skull',
        name: 'Лич',
      },
    ],
  },
  {
    name: 'Магические существа',
    icons: [
      {
        id: 'daemon-skull',
        name: 'Демон',
      },
      {
        id: 'devil-mask',
        name: 'Дьявол',
      },
      {
        id: 'imp',
        name: 'Бес',
      },
      {
        id: 'imp-laugh',
        name: 'Чертёнок',
      },
      {
        id: 'angel-wings',
        name: 'Ангел',
      },
      {
        id: 'fairy',
        name: 'Фея',
      },
      {
        id: 'djinn',
        name: 'Джинн',
      },
      {
        id: 'gargoyle',
        name: 'Горгулья',
      },
      {
        id: 'rock-golem',
        name: 'Каменный голем',
      },
      {
        id: 'metal-golem-head',
        name: 'Железный голем',
      },
      {
        id: 'frankenstein-creature',
        name: 'Голем из плоти',
      },
      {
        id: 'mecha-head',
        name: 'Живой доспех',
      },
      {
        id: 'sword-brandish',
        name: 'Летающий меч',
      },
      {
        id: 'flame',
        name: 'Огонь',
      },
      {
        id: 'wave-crest',
        name: 'Вода',
      },
      {
        id: 'whirlwind',
        name: 'Воздух',
      },
      {
        id: 'ice-golem',
        name: 'Лёд',
      },
      {
        id: 'slime',
        name: 'Слизь',
      },
      {
        id: 'cube',
        name: 'Куб',
      },
      {
        id: 'evil-tree',
        name: 'Древень',
      },
      {
        id: 'mushrooms-cluster',
        name: 'Грибы',
      },
      {
        id: 'carnivorous-plant',
        name: 'Хищное растение',
      },
    ],
  },
];

const iconIds = new Set(
  iconGroups.flatMap(({ icons }) => icons.map(({ id }) => id)),
);

export const isIconId = (id: string) => iconIds.has(id);
