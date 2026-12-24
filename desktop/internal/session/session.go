// Package session holds the editor's open screenpack, independent of any GUI toolkit so it can be
// tested without a display. The screenpack library does the reading, the checking, the drawing and the
// writing (only the lines of an edit change, comments stay); the session moves parts of the model and
// keeps the steps to undo.
package session

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/openkakutou/screenpack"
	"github.com/openkakutou/screenpack/view"
)

// Session is one screenpack folder opened for editing.
type Session struct {
	dir  string
	doc  *screenpack.Document
	def  *screenpack.Screenpack
	pack *view.Pack
	// clean is the model as last read or written; undo and redo hold the models before and after a move.
	clean string
	undo  []string
	redo  []string
}

// Open loads the screenpack in dir. Every problem it has is in the error, with file and line.
func Open(dir string) (*Session, error) {
	doc, err := screenpack.LoadDocument(os.DirFS(dir))
	if err != nil {
		return nil, err
	}
	def, err := screenpack.Load(screenpack.DefaultFS())
	if err != nil {
		return nil, fmt.Errorf("the default screenpack: %w", err)
	}
	s := &Session{dir: dir, doc: doc, def: def}
	s.clean = s.snapshot()
	return s, nil
}

// Dir is the folder the screenpack was opened from.
func (s *Session) Dir() string { return s.dir }

// Name is the screenpack's own name.
func (s *Session) Name() string { return s.doc.Screenpack.Name }

func (s *Session) snapshot() string {
	data, err := json.Marshal(s.doc.Screenpack)
	if err != nil {
		panic(err) // the model is made of plain values
	}
	return string(data)
}

func (s *Session) restore(snapshot string) error {
	var model screenpack.Screenpack
	if err := json.Unmarshal([]byte(snapshot), &model); err != nil {
		return err
	}
	s.doc.Screenpack = &model
	s.pack = nil
	return nil
}

// Dirty says whether the model differs from what was last read or written.
func (s *Session) Dirty() bool { return s.snapshot() != s.clean }

// Draw lays a screen out at a size, with the sample content of the library, and gives the pack the
// picture's fonts and images come from.
func (s *Session) Draw(screen string, w, h int, opts view.Options) (*view.Drawing, *view.Pack, error) {
	if s.pack == nil {
		pack, err := view.NewPack(s.doc.Screenpack, s.def, os.DirFS(s.dir), screenpack.DefaultFS())
		if err != nil {
			return nil, nil, err
		}
		s.pack = pack
	}
	drawing, err := s.pack.DrawWith(screen, w, h, 5000, opts)
	if err != nil {
		return nil, nil, err
	}
	return drawing, s.pack, nil
}

// Assets are the two file systems pictures are read from: the screenpack's folder and the default screenpack.
func (s *Session) Assets() [2]fs.FS { return [2]fs.FS{os.DirFS(s.dir), screenpack.DefaultFS()} }

// ErrNotEditable says a part is not in the screenpack's own files, or has no place to move.
var ErrNotEditable = errors.New("this part cannot be moved: the screenpack's own files do not place it")

// Move moves a part (its id is the library's: "title/logo", "title/background/1") by units of a hundredth
// of the screen's height. Its anchor stays, its offset changes, to a tenth of a unit.
func (s *Session) Move(partID string, dx, dy float64) error {
	before := s.snapshot()
	var tree map[string]any
	if err := json.Unmarshal([]byte(before), &tree); err != nil {
		return err
	}
	node := walk(tree, append([]string{"screens"}, strings.Split(partID, "/")...))
	offset, ok := node["offset"].([]any)
	if node == nil || !ok || len(offset) != 2 {
		return ErrNotEditable
	}
	x, _ := offset[0].(float64)
	y, _ := offset[1].(float64)
	node["offset"] = []any{round(x + dx), round(y + dy)}
	edited, err := json.Marshal(tree)
	if err != nil {
		return err
	}
	if err := s.restore(string(edited)); err != nil {
		return err
	}
	s.undo = append(s.undo, before)
	s.redo = nil
	return nil
}

func round(v float64) float64 {
	r := math.Round(v*10) / 10
	if r == 0 {
		return 0
	}
	return r
}

func walk(root map[string]any, path []string) map[string]any {
	var node any = root
	for _, step := range path {
		switch n := node.(type) {
		case map[string]any:
			node = n[step]
		case []any:
			i, err := strconv.Atoi(step)
			if err != nil || i < 0 || i >= len(n) {
				return nil
			}
			node = n[i]
		default:
			return nil
		}
	}
	out, _ := node.(map[string]any)
	return out
}

// Offset is a part's offset, for the status line; ok is false for a part that has none.
func (s *Session) Offset(partID string) (x, y float64, ok bool) {
	var tree map[string]any
	if json.Unmarshal([]byte(s.snapshot()), &tree) != nil {
		return 0, 0, false
	}
	node := walk(tree, append([]string{"screens"}, strings.Split(partID, "/")...))
	offset, isList := node["offset"].([]any)
	if node == nil || !isList || len(offset) != 2 {
		return 0, 0, false
	}
	x, _ = offset[0].(float64)
	y, _ = offset[1].(float64)
	return x, y, true
}

// Undo takes the last move back; false when there is none.
func (s *Session) Undo() bool {
	if len(s.undo) == 0 {
		return false
	}
	now := s.snapshot()
	last := s.undo[len(s.undo)-1]
	s.undo = s.undo[:len(s.undo)-1]
	if s.restore(last) != nil {
		return false
	}
	s.redo = append(s.redo, now)
	return true
}

// Redo puts back the move undone; false when there is none.
func (s *Session) Redo() bool {
	if len(s.redo) == 0 {
		return false
	}
	now := s.snapshot()
	next := s.redo[len(s.redo)-1]
	s.redo = s.redo[:len(s.redo)-1]
	if s.restore(next) != nil {
		return false
	}
	s.undo = append(s.undo, now)
	return true
}

// CanUndo and CanRedo say whether there is a move to take back or to put back.
func (s *Session) CanUndo() bool { return len(s.undo) > 0 }
func (s *Session) CanRedo() bool { return len(s.redo) > 0 }

// Save writes the files the edits changed, and only those, over the ones in the folder (each through a
// temp file in its own folder, so a failure never truncates the original), then reads the folder again.
// It gives the names of the files written. A model the library would refuse is an error with file and line,
// and nothing is written.
func (s *Session) Save() ([]string, error) {
	out, err := s.doc.Save()
	if err != nil {
		return nil, err
	}
	for _, name := range out.Changed {
		if err := writeFile(filepath.Join(s.dir, filepath.FromSlash(name)), out.Files[name]); err != nil {
			return nil, fmt.Errorf("saving %s: %w", name, err)
		}
	}
	for _, name := range out.Removed {
		if err := os.Remove(filepath.Join(s.dir, filepath.FromSlash(name))); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("removing %s: %w", name, err)
		}
	}
	doc, err := screenpack.LoadDocument(os.DirFS(s.dir))
	if err != nil {
		return nil, fmt.Errorf("reading %s again: %w", filepath.Base(s.dir), err)
	}
	s.doc = doc
	s.pack = nil
	s.clean = s.snapshot()
	s.undo, s.redo = nil, nil
	return out.Changed, nil
}

func writeFile(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".save-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}
