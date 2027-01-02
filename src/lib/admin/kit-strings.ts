import type { Strings } from '@fykyby/svelte-ui';
import type { ComponentProps } from 'svelte';
import { getLanguage, type Language } from '../core/language.js';

type KitStrings = ComponentProps<typeof Strings.Provider>['strings'];

const plural = new Intl.PluralRules('pl');

function countRows(count: number): string {
	const form = plural.select(count);
	return `${count} ${form === 'one' ? 'wiersz' : form === 'few' ? 'wiersze' : 'wierszy'}`;
}

const inList = (list: string | undefined) => (list ? ` na liście ${list}` : '');

/** The texts that the kit's components write themselves. They are in English already. */
const KIT_STRINGS: Record<Language, KitStrings> = {
	en: {},
	pl: {
		close: 'Zamknij',
		loading: 'Wczytywanie',
		previousPage: 'Poprzednia strona',
		nextPage: 'Następna strona',
		pageOf: (page, total) => `Strona ${page} z ${total}`,
		search: 'Szukaj…',
		dismiss: 'Odrzuć',
		breadcrumb: 'Okruszki nawigacyjne',
		morePages: 'Więcej stron',
		copy: 'Kopiuj',
		copied: 'Skopiowano',
		showOptions: 'Pokaż opcje',
		commandMenu: 'Menu poleceń',
		noResults: 'Brak wyników.',
		rowCount: countRows,
		selectedCount: (selected, count) => `Zaznaczono ${selected} z ${count}`,
		selectAll: 'Zaznacz wszystkie wiersze',
		selectRow: 'Zaznacz wiersz',
		openCalendar: 'Otwórz kalendarz',
		previousMonth: 'Poprzedni miesiąc',
		nextMonth: 'Następny miesiąc',
		dragItem: (item) => `Przenieś ${item}`,
		draggable: 'Można przeciągać',
		dragHint:
			'Naciśnij spację, aby podnieść, strzałki, aby przenieść, spację, aby upuścić, lub Escape, aby anulować.',
		itemNumber: (position) => `element ${position}`,
		itemPickedUp: (item, position, total, list) =>
			`Podniesiono: ${item}. Pozycja ${position} z ${total}${inList(list)}.`,
		itemMoved: (item, position, total, list) =>
			`${item}: przeniesiono na pozycję ${position} z ${total}${inList(list)}.`,
		itemDropped: (item, position, total, list) =>
			`${item}: upuszczono na pozycji ${position} z ${total}${inList(list)}.`,
		itemReturned: (item) => `${item}: z powrotem na swoim miejscu.`,
		dropFiles: 'Upuść tu pliki lub kliknij, aby wybrać',
		chosenFiles: 'Wybrane pliki',
		removeFile: (name) => `Usuń ${name}`,
		mainNavigation: 'Główna nawigacja',
		openMenu: 'Otwórz menu',
		closeMenu: 'Zamknij menu',
		sidebar: 'Panel boczny',
		toggleSidebar: 'Przełącz panel boczny',
		closeSidebar: 'Zamknij panel boczny',
		pagination: 'Strony listy',
		previous: 'Poprzednia',
		next: 'Następna',
		page: (page) => `Strona ${page}`,
		qrCode: 'Kod QR',
		removeTag: (tag) => `Usuń ${tag}`,
		tagAdded: (tag) => `Dodano ${tag}`,
		tagRemoved: (tag) => `Usunięto ${tag}`,
		toggleTheme: 'Przełącz tryb ciemny'
	}
};

export const getKitStrings = (): KitStrings => KIT_STRINGS[getLanguage()];
