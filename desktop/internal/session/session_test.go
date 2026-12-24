package session

import (
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/openkakutou/screenpack"
	"github.com/openkakutou/screenpack/view"
)

// folder writes the default screenpack to a temporary folder, comments added to its title screen, and
// gives the folder.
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
		if name == "screens/title.json" {
			data = []byte(strings.Replace(string(data), `"logo":`, "// my logo\n  \"logo\":", 1))
		}
		return os.WriteFile(target, data, 0o644)
	})
	if err != nil {
		t.Fatal(err)
	}
	return dir
}

func read(t *testing.T, dir, name string) string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func TestOpen_ReadsAScreenpackFolderAndNamesWhatIsWrongWithFileAndLine(t *testing.T) {
	s, err := Open(folder(t))
	if err != nil {
		t.Fatal(err)
	}
	if s.Name() != "OpenKakutou" || s.Dirty() {
		t.Errorf("name %q, dirty %v", s.Name(), s.Dirty())
	}

	broken := folder(t)
	if err := os.WriteFile(filepath.Join(broken, "screens", "pause.json"), []byte("{\n\n  \"formatVersion\": 1,\n  oops\n}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err = Open(broken)
	if err == nil || !strings.Contains(err.Error(), "screens/pause.json:") {
		t.Errorf("error = %v, want one naming screens/pause.json and a line", err)
	}
}

func TestDraw_LaysOutAScreenWithItsParts(t *testing.T) {
	s, _ := Open(folder(t))

	drawing, pack, err := s.Draw("title", 800, 450, view.Options{})

	if err != nil || pack == nil {
		t.Fatal(err)
	}
	found := false
	for _, part := range drawing.Parts {
		found = found || part.ID == "title/logo"
	}
	if !found {
		t.Error("the title has no logo part")
	}
	if _, _, err := s.Draw("credits", 800, 450, view.Options{}); err == nil {
		t.Error("an unknown screen is drawn")
	}
}

func TestMove_ChangesTheOffsetAndKeepsTheAnchorUndoAndRedoWalkTheSteps(t *testing.T) {
	s, _ := Open(folder(t))
	x0, y0, ok := s.Offset("title/logo")
	if !ok {
		t.Fatal("the logo has no offset")
	}

	if err := s.Move("title/logo", 3, -2); err != nil {
		t.Fatal(err)
	}

	x, y, _ := s.Offset("title/logo")
	if x != x0+3 || y != y0-2 || !s.Dirty() || !s.CanUndo() {
		t.Errorf("offset %v,%v dirty %v canUndo %v", x, y, s.Dirty(), s.CanUndo())
	}
	if !s.Undo() {
		t.Fatal("no undo")
	}
	if x, y, _ := s.Offset("title/logo"); x != x0 || y != y0 || s.Dirty() {
		t.Errorf("after undo: %v,%v dirty %v", x, y, s.Dirty())
	}
	if !s.Redo() {
		t.Fatal("no redo")
	}
	if x, _, _ := s.Offset("title/logo"); x != x0+3 {
		t.Errorf("after redo: %v", x)
	}
}

func TestMove_RoundsToATenthAndRefusesAPartWithNoPlace(t *testing.T) {
	s, _ := Open(folder(t))
	_ = s.Move("title/logo", 0.1, 0.2)
	_ = s.Move("title/logo", 0.1, 0.1)
	_, y0, _ := s.Offset("title/logo")
	if y0 != 14.3 {
		t.Errorf("y = %v, want 14.3 and no 14.299999999999999", y0)
	}
	if err := s.Move("title/nothing", 1, 0); err != ErrNotEditable {
		t.Errorf("error = %v, want ErrNotEditable", err)
	}
	if err := s.Move("title/background/1", 1, 0); err != nil {
		t.Errorf("a list element of the model cannot be moved: %v", err)
	}
}

func TestSave_WritesOnlyTheFileOfTheMoveChangingOnlyItsLineAndKeepingTheComment(t *testing.T) {
	dir := folder(t)
	before := read(t, dir, "screens/title.json")
	untouched := read(t, dir, "screens/pause.json")
	s, _ := Open(dir)
	_ = s.Move("title/logo", 0, 10)

	written, err := s.Save()

	if err != nil {
		t.Fatal(err)
	}
	if len(written) != 1 || written[0] != "screens/title.json" {
		t.Fatalf("written %v, want screens/title.json only", written)
	}
	after := read(t, dir, "screens/title.json")
	a, b := strings.Split(before, "\n"), strings.Split(after, "\n")
	if len(a) != len(b) {
		t.Fatalf("lines %d -> %d", len(a), len(b))
	}
	differ := 0
	for i := range a {
		if a[i] != b[i] {
			differ++
		}
	}
	if differ != 1 || !strings.Contains(after, "// my logo") {
		t.Errorf("%d lines differ, comment kept: %v", differ, strings.Contains(after, "// my logo"))
	}
	if read(t, dir, "screens/pause.json") != untouched {
		t.Error("a file that was not edited changed")
	}
	if s.Dirty() || s.CanUndo() {
		t.Errorf("after a save: dirty %v canUndo %v", s.Dirty(), s.CanUndo())
	}
	if y, _ := func() (float64, bool) { _, y, ok := s.Offset("title/logo"); return y, ok }(); y != 24 {
		t.Errorf("y after the save read again = %v, want 24", y)
	}
}

func TestSave_ChangesNothingForAScreenpackThatWasNotEdited(t *testing.T) {
	dir := folder(t)
	s, _ := Open(dir)

	written, err := s.Save()

	if err != nil || len(written) != 0 {
		t.Errorf("written %v, error %v", written, err)
	}
}
