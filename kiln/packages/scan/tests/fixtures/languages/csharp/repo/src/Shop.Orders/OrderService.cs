using System.Collections.Generic;
using static Shop.Pricing.Rules.Discounts;
using Money = Shop.Pricing.Money;

namespace Shop.Orders;

/* using Shop.Stock; */
public sealed class OrderService
{
    private const int Limit = 100;

    public async Task<Money> Place(string url)
    {
        var brace = '{';
        return Apply(url, $"{url} {{x}}");
    }

    public int Count => 3;
}
