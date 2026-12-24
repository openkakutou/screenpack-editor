// Package ui is the Fyne front end of the desktop editor: the screens and the parts of the one shown, the
// picture, and the keys that move a part.
package ui

import (
	"fmt"
	"path/filepath"
	"strings"

	"fyne.io/fyne/v2"
	"fyne.io/fyne/v2/canvas"
	"fyne.io/fyne/v2/container"
	"fyne.io/fyne/v2/dialog"
	"fyne.io/fyne/v2/driver/desktop"
	"fyne.io/fyne/v2/widget"

	"github.com/openkakutou/screenpack-editor/desktop/internal/paint"
	"github.com/openkakutou/screenpack-editor/desktop/internal/session"
	"github.com/openkakutou/screenpack/view"
)

// AppTitle is the app's own name: never translated.
const AppTitle = "Screenpack Editor"

const (
	pictureWidth  = 800
	pictureHeight = 450
)

// Editor is the main window content: open a screenpack folder, choose a screen and a part, move it, save.
type Editor struct {
	win        fyne.Window
	sess       *session.Session
	screens    *widget.List
	parts      *widget.List
	picture    *canvas.Image
	status     *widget.Label
	saveButton *widget.Button
	undoButton *widget.Button
	redoButton *widget.Button
	content    fyne.CanvasObject

	screen   string
	partIDs  []string
	selected string
}

// New builds the editor window content. Open shows the platform's folder picker.
func New(win fyne.Window) *Editor {
	e := &Editor{win: win, status: widget.NewLabel("Open a screenpack folder to start.")}
	e.screens = widget.NewList(
		func() int { return len(view.ScreenNames) },
		func() fyne.CanvasObject { return widget.NewLabel("screen") },
		func(i widget.ListItemID, o fyne.CanvasObject) { o.(*widget.Label).SetText(view.ScreenNames[i]) },
	)
	e.screens.OnSelected = func(i widget.ListItemID) { e.chooseScreen(view.ScreenNames[i]) }
	e.parts = widget.NewList(
		func() int { return len(e.partIDs) },
		func() fyne.CanvasObject { return widget.NewLabel("part") },
		func(i widget.ListItemID, o fyne.CanvasObject) { o.(*widget.Label).SetText(partLabel(e.partIDs[i])) },
	)
	e.parts.OnSelected = func(i widget.ListItemID) { e.choosePart(e.partIDs[i]) }
	e.picture = canvas.NewImageFromImage(nil)
	e.picture.FillMode = canvas.ImageFillContain
	e.picture.SetMinSize(fyne.NewSize(pictureWidth/2, pictureHeight/2))

	e.saveButton = widget.NewButton("Save", e.save)
	e.undoButton = widget.NewButton("Undo", e.undo)
	e.redoButton = widget.NewButton("Redo", e.redo)
	toolbar := container.NewHBox(widget.NewButton("Open…", e.openDialog), e.undoButton, e.redoButton, e.saveButton)
	left := container.NewVSplit(e.screens, e.parts)
	e.content = container.NewBorder(toolbar, e.status, left, nil, e.picture)
	e.refresh()

	canvas := win.Canvas()
	canvas.AddShortcut(&desktop.CustomShortcut{KeyName: fyne.KeyO, Modifier: fyne.KeyModifierShortcutDefault}, func(fyne.Shortcut) { e.openDialog() })
	canvas.AddShortcut(&desktop.CustomShortcut{KeyName: fyne.KeyS, Modifier: fyne.KeyModifierShortcutDefault}, func(fyne.Shortcut) { e.save() })
	canvas.AddShortcut(&desktop.CustomShortcut{KeyName: fyne.KeyZ, Modifier: fyne.KeyModifierShortcutDefault}, func(fyne.Shortcut) { e.undo() })
	canvas.AddShortcut(&desktop.CustomShortcut{KeyName: fyne.KeyY, Modifier: fyne.KeyModifierShortcutDefault}, func(fyne.Shortcut) { e.redo() })
	// The arrow keys move the chosen part by a unit, with Shift by ten.
	for key, step := range map[fyne.KeyName][2]float64{fyne.KeyLeft: {-1, 0}, fyne.KeyRight: {1, 0}, fyne.KeyUp: {0, -1}, fyne.KeyDown: {0, 1}} {
		canvas.AddShortcut(&desktop.CustomShortcut{KeyName: key}, func(fyne.Shortcut) { e.nudge(step[0], step[1]) })
		canvas.AddShortcut(&desktop.CustomShortcut{KeyName: key, Modifier: fyne.KeyModifierShift}, func(fyne.Shortcut) { e.nudge(step[0]*10, step[1]*10) })
	}
	return e
}

// Content is the widget tree to set on the window.
func (e *Editor) Content() fyne.CanvasObject { return e.content }

// Load opens the screenpack in dir. A failure is said in the status line, every problem with its file and
// line, and leaves the screenpack that was open as it was.
func (e *Editor) Load(dir string) {
	s, err := session.Open(dir)
	if err != nil {
		e.status.SetText("Cannot open the screenpack: " + strings.ReplaceAll(err.Error(), "\n", "; "))
		return
	}
	e.sess = s
	e.selected = ""
	e.status.SetText("Opened " + s.Name())
	e.screens.Select(0)
	e.refresh()
}

// Session is the open screenpack, nil before one is opened (for tests).
func (e *Editor) Session() *session.Session { return e.sess }

func (e *Editor) openDialog() {
	dialog.NewFolderOpen(func(dir fyne.ListableURI, err error) {
		if err != nil {
			e.status.SetText("Cannot open the screenpack: " + err.Error())
			return
		}
		if dir == nil {
			return // the picker was cancelled
		}
		e.Load(dir.Path())
	}, e.win).Show()
}

func (e *Editor) chooseScreen(name string) {
	e.screen = name
	e.selected = ""
	e.draw()
}

func (e *Editor) choosePart(id string) {
	e.selected = id
	e.describe()
}

// draw lays the shown screen out and paints it; the parts of the screen are listed from the same drawing.
func (e *Editor) draw() {
	if e.sess == nil || e.screen == "" {
		return
	}
	drawing, pack, err := e.sess.Draw(e.screen, pictureWidth, pictureHeight, view.Options{})
	if err != nil {
		e.status.SetText("Cannot draw " + e.screen + ": " + err.Error())
		return
	}
	e.picture.Image = paint.New(pack, e.sess.Assets()).Render(drawing)
	e.picture.Refresh()
	e.partIDs = e.partIDs[:0]
	for _, part := range drawing.Parts {
		e.partIDs = append(e.partIDs, part.ID)
	}
	e.parts.Refresh()
	e.describe()
}

func (e *Editor) describe() {
	if e.sess == nil || e.selected == "" {
		return
	}
	if x, y, ok := e.sess.Offset(e.selected); ok {
		e.status.SetText(fmt.Sprintf("%s: %g across, %g down", partLabel(e.selected), x, y))
		return
	}
	e.status.SetText(partLabel(e.selected))
}

func (e *Editor) nudge(dx, dy float64) {
	if e.sess == nil || e.selected == "" {
		return
	}
	if err := e.sess.Move(e.selected, dx, dy); err != nil {
		e.status.SetText(err.Error())
		return
	}
	e.draw()
	e.refresh()
}

func (e *Editor) undo() {
	if e.sess != nil && e.sess.Undo() {
		e.draw()
		e.refresh()
	}
}

func (e *Editor) redo() {
	if e.sess != nil && e.sess.Redo() {
		e.draw()
		e.refresh()
	}
}

func (e *Editor) save() {
	if e.sess == nil || !e.sess.Dirty() {
		return
	}
	written, err := e.sess.Save()
	if err != nil {
		e.status.SetText("Not saved: " + strings.ReplaceAll(err.Error(), "\n", "; ") + ". Your edits are still here.")
		e.refresh()
		return
	}
	e.status.SetText("Saved " + strings.Join(written, ", "))
	e.refresh()
}

// refresh syncs the buttons and the window title with the unsaved state.
func (e *Editor) refresh() {
	set := func(b *widget.Button, on bool) {
		if on {
			b.Enable()
		} else {
			b.Disable()
		}
	}
	if e.sess == nil {
		set(e.saveButton, false)
		set(e.undoButton, false)
		set(e.redoButton, false)
		e.win.SetTitle(AppTitle)
		return
	}
	title := fmt.Sprintf("%s - %s", AppTitle, filepath.Base(e.sess.Dir()))
	if e.sess.Dirty() {
		title += " *"
	}
	e.win.SetTitle(title)
	set(e.saveButton, e.sess.Dirty())
	set(e.undoButton, e.sess.CanUndo())
	set(e.redoButton, e.sess.CanRedo())
}

// partLabel is "title/logo" as "title / logo": the id is the library's, shown plainly.
func partLabel(id string) string { return strings.ReplaceAll(id, "/", " / ") }
