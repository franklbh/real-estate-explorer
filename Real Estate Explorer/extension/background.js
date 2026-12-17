// The built-in side panel toggle can open the UI without granting activeTab.
// Reset the old preference on upgrade and handle the toolbar click directly.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
chrome.action.onClicked.addListener(({ windowId }) => chrome.sidePanel.open({ windowId }))
