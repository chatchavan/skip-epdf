// The toolbar button only opens the settings page.
browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
