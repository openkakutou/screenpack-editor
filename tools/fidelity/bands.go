package main

import (
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"os"
	"sort"
)

type seg struct{ x0, y0, x1, y1 int }

func lum(img image.Image, x, y int) float64 {
	r, g, b, _ := img.At(x, y).RGBA()
	return (0.299*float64(r) + 0.587*float64(g) + 0.114*float64(b)) / 257
}

// segments are the boxes of the bright ink (text, mostly): bands of rows, split where a gap is wide.
func segments(img image.Image, threshold float64) []seg {
	b := img.Bounds()
	var out []seg
	inBand := false
	var y0 int
	flush := func(y1 int) {
		cols := make([]bool, b.Dx())
		for y := y0; y <= y1; y++ {
			for x := b.Min.X; x < b.Max.X; x++ {
				if lum(img, x, y) > threshold {
					cols[x-b.Min.X] = true
				}
			}
		}
		start := -1
		gap := 0
		for x := 0; x <= len(cols); x++ {
			on := x < len(cols) && cols[x]
			if on {
				if start < 0 {
					start = x
				}
				gap = 0
			} else if start >= 0 {
				gap++
				if gap > 36 || x == len(cols) {
					out = append(out, seg{start, y0, x - gap, y1})
					start = -1
				}
			}
		}
	}
	empty := 0
	for y := b.Min.Y; y < b.Max.Y; y++ {
		any := false
		for x := b.Min.X; x < b.Max.X && !any; x++ {
			any = lum(img, x, y) > threshold
		}
		if any {
			if !inBand {
				inBand, y0 = true, y
			}
			empty = 0
		} else if inBand {
			empty++
			if empty > 3 {
				flush(y - empty)
				inBand = false
			}
		}
	}
	if inBand {
		flush(b.Max.Y - 1)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].y0/8 != out[j].y0/8 {
			return out[i].y0 < out[j].y0
		}
		return out[i].x0 < out[j].x0
	})
	return out
}

func read(path string) image.Image {
	f, err := os.Open(path)
	if err != nil {
		panic(err)
	}
	defer f.Close()
	img, err := png.Decode(f)
	if err != nil {
		panic(err)
	}
	return img
}

// compareInk prints the boxes of the ink of the game's capture and of the drawing, and how far apart they are.
func compareInk(name, game, mine string, threshold float64, ignore []seg) {
	a, b := segments(masked(read(game), ignore), threshold), segments(masked(read(mine), ignore), threshold)
	fmt.Printf("%s: game %d ink boxes, editor %d\n", name, len(a), len(b))
	n := min(len(a), len(b))
	worst := 0
	for i := 0; i < n; i++ {
		d := [4]int{b[i].x0 - a[i].x0, b[i].y0 - a[i].y0, b[i].x1 - a[i].x1, b[i].y1 - a[i].y1}
		for _, v := range d {
			if v < 0 {
				v = -v
			}
			worst = max(worst, v)
		}
		fmt.Printf("  game %v  editor %v  delta(x0,y0,x1,y1) %v\n", a[i], b[i], d)
	}
	for i := n; i < len(a); i++ {
		fmt.Printf("  game only %v\n", a[i])
	}
	for i := n; i < len(b); i++ {
		fmt.Printf("  editor only %v\n", b[i])
	}
	fmt.Printf("  worst delta %d px\n", worst)
}

// masked paints the areas the comparison ignores black, so that what is in them (a portrait) cannot join the boxes of the text around it.
func masked(img image.Image, ignore []seg) image.Image {
	if len(ignore) == 0 {
		return img
	}
	out := image.NewRGBA(img.Bounds())
	draw.Draw(out, out.Bounds(), img, img.Bounds().Min, draw.Src)
	for _, area := range ignore {
		draw.Draw(out, image.Rect(area.x0, area.y0, area.x1, area.y1), image.NewUniform(color.Black), image.Point{}, draw.Src)
	}
	return out
}
