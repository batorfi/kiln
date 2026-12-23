// Package orders takes orders.
package orders

import "example.com/shop/pkg/money"
import "example.com/shop/internal/orders/events"

const Limit = 100

// Service places orders.
type Service struct {
	total money.Money
}

func (s *Service) Total() money.Money {
	return s.total
}

func Place(r rune) string {
	/* import "example.com/shop/internal/reports" */
	events.Send()
	return string(r)
}
