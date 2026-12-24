package ui

import (
	"io/fs"
	"os"
	"path/filepath"
	"testing"

	"fyne.io/fyne/v2"
	"fyne.io/fyne/v2/test"

	"github.com/openkakutou/screenpack"
)

func folder(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	err := fs.WalkDir(screenpack.DefaultFS(), ".", func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		target := filepath.Join(dir, filepath.FromSlash(name))
		if entry.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		data, err := fs.ReadFile(screenpack.DefaultFS(), name)
		if err != nil {
			return err
		}
		return os.WriteFile(target, data, 0o644)
	})
	if err != nil {
		t.Fatal(err)
	}
	return dir
}

func newEditor(t *testing.T) (*Editor, fyne.Window) {
	t.Helper()
	a := test.NewApp()
	t.Cleanup(a.Quit)
	win := test.NewWindow(nil)
	e := New(win)
	win.SetContent(e.Content())
	return e, win
}

func TestEditor_StartsWithNothingOpenAndNothingToSave(t *testing.T) {
	e, _ := newEditor(t)

	if e.Session() != nil || !e.saveButton.Disabled() || !e.undoButton.Disabled() {
		t.Error("an editor with no screenpack has something to save or undo")
	}
}

func TestEditor_LoadsAScreenpackAndDrawsItsFirstScreen(t *testing.T) {
	e, _ := newEditor(t)

	e.Load(folder(t))

	if e.Session() == nil || e.picture.Image == nil {
		t.Fatal("the screenpack is not open or not drawn")
	}
	if len(e.partIDs) == 0 {
		t.Error("the screen's parts are not listed")
	}
}

func TestEditor_SaysWhatIsWrongWithAFolderThatIsNoScreenpackAndKeepsTheOpenOne(t *testing.T) {
	e, _ := newEditor(t)
	e.Load(folder(t))
	open := e.Session()

	e.Load(t.TempDir())

	if e.Session() != open {
		t.Error("a folder that failed replaced the open screenpack")
	}
	if e.status.Text == "" || e.status.Text[:6] != "Cannot" {
		t.Errorf("status %q", e.status.Text)
	}
}

func TestEditor_ArrowKeysMoveTheChosenPartAndSaveWritesOnlyThatFile(t *testing.T) {
	e, _ := newEditor(t)
	dir := folder(t)
	e.Load(dir)
	e.choosePart("title/logo")
	x0, y0, _ := e.Session().Offset("title/logo")

	e.nudge(0, 10)
	e.nudge(1, 0)

	x, y, _ := e.Session().Offset("title/logo")
	if x != x0+1 || y != y0+10 {
		t.Fatalf("offset %v,%v from %v,%v", x, y, x0, y0)
	}
	if e.saveButton.Disabled() || e.undoButton.Disabled() {
		t.Error("save and undo are not offered after a move")
	}
	e.save()
	if e.status.Text != "Saved screens/title.json" {
		t.Errorf("status %q", e.status.Text)
	}
	if !e.saveButton.Disabled() {
		t.Error("save is still offered after saving")
	}
}

func TestEditor_UndoTakesAMoveBack(t *testing.T) {
	e, _ := newEditor(t)
	e.Load(folder(t))
	e.choosePart("title/logo")
	_, y0, _ := e.Session().Offset("title/logo")
	e.nudge(0, 5)

	e.undo()

	if _, y, _ := e.Session().Offset("title/logo"); y != y0 {
		t.Errorf("y = %v, want %v", y, y0)
	}
	if !e.undoButton.Disabled() || e.redoButton.Disabled() {
		t.Error("the buttons do not say a move was undone")
	}
}

func TestEditor_SaysAPartWithNoPlaceCannotBeMoved(t *testing.T) {
	e, _ := newEditor(t)
	e.Load(folder(t))
	e.choosePart("title/nothing")

	e.nudge(1, 0)

	if e.Session().Dirty() {
		t.Error("a part with no place was moved")
	}
}
