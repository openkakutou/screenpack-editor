package main

import (
	"fmt"
	"image"
)

// reddish returns the bounding box of the pixels that are clearly more red than blue, within a band.
func reddish(img image.Image, y0, y1 int) seg {
	s := seg{9999, 9999, -1, -1}
	for y := y0; y < y1; y++ {
		for x := 0; x < img.Bounds().Dx(); x++ {
			r, g, b, _ := img.At(x, y).RGBA()
			if int(r>>8) > int(b>>8)+22 && int(r>>8) > int(g>>8)+14 && r>>8 < 200 {
				s.x0, s.x1, s.y0, s.y1 = min(s.x0, x), max(s.x1, x), min(s.y0, y), max(s.y1, y)
			}
		}
	}
	return s
}

func compareRed(name, game, mine string, y0, y1 int) {
	a, b := reddish(read(game), y0, y1), reddish(read(mine), y0, y1)
	fmt.Printf("%s cursor (reddish box): game %v editor %v\n", name, a, b)
}
