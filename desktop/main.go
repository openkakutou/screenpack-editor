// Command screenpack-editor-desktop is the native Fyne build of the screenpack editor: it opens a
// screenpack folder, draws each screen as the game does (the `screenpack` library's own layout),
// moves the parts of a screen with the arrow keys and saves only the lines that changed.
package main

import (
	"os"

	"fyne.io/fyne/v2"
	"fyne.io/fyne/v2/app"

	"github.com/openkakutou/screenpack-editor/desktop/internal/ui"
)

func main() {
	a := app.New()
	win := a.NewWindow(ui.AppTitle)
	editor := ui.New(win)
	win.SetContent(editor.Content())
	win.Resize(fyne.NewSize(1100, 640))
	if len(os.Args) > 1 {
		editor.Load(os.Args[1])
	}
	win.ShowAndRun()
}
