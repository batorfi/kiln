package money

type Money struct{ Amount int }

func New(a int) Money { return Money{a} }
