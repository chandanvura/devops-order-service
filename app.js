const express = require('express');
const client  = require('prom-client');
const app     = express();
app.use(express.json());
const PORT = process.env.PORT || 3002;

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestCounter = new client.Counter({
  name: 'order_service_requests_total',
  help: 'Total number of requests to order service',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
});

const httpRequestDuration = new client.Histogram({
  name: 'order_service_request_duration_seconds',
  help: 'Request duration in seconds',
  labelNames: ['method', 'route'],
  registers: [register]
});

let orders = [
  { id: 1, productId: 1, quantity: 2, status: 'delivered', total: 1998 },
  { id: 2, productId: 3, quantity: 1, status: 'pending',   total: 499  },
  { id: 3, productId: 2, quantity: 1, status: 'shipped',   total: 699  },
];
let nextId = 4;

app.use((req, res, next) => {
  const end = httpRequestDuration.startTimer({ method: req.method, route: req.path });
  res.on('finish', () => {
    httpRequestCounter.inc({ method: req.method, route: req.path, status: res.statusCode });
    end();
  });
  next();
});

app.get('/orders', (req, res) => {
  res.json({ service: 'order-service', count: orders.length, data: orders });
});

app.get('/orders/:id', (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json({ service: 'order-service', data: order });
});

app.post('/orders', (req, res) => {
  const { productId, quantity, total } = req.body;
  if (!productId || !quantity || !total)
    return res.status(400).json({ error: 'productId, quantity, total required' });
  const newOrder = { id: nextId++, productId, quantity, status: 'pending', total };
  orders.push(newOrder);
  res.status(201).json({ service: 'order-service', data: newOrder });
});

app.patch('/orders/:id/status', (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found' });
  order.status = req.body.status;
  res.json({ service: 'order-service', data: order });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'order-service', timestamp: new Date().toISOString() });
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

app.listen(PORT, () => {
  console.log(`Order Service running on port ${PORT}`);
});