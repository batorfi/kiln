package main

import (
	"fmt"
	chi "github.com/go-chi/chi/v5"

	"example.com/shop/internal/orders"
	_ "example.com/shop/internal/stock"
	"example.com/shop/internal/missing"
)

func main() {
	raw := `import "example.com/shop/internal/reports"`
	fmt.Println(raw, chi.NewRouter(), orders.Place('"'), missing.X)
}
