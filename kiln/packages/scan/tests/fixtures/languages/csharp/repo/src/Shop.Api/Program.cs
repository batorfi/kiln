using Serilog;
using Shop.Common;
using Shop.Vanished;
#region it's a region
var url = @"C:\temp\";
var text = "using Shop.Stock;";
#endregion
var app = new OrderService();
app.Place(url + text);
