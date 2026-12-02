# Run Your Own Pace - Node.js shop with MongoDB (Compass)

## Run
1. Open a terminal in this folder (the one with server.js)
2. npm.cmd install        (one time only - installs the "mongodb" package)
3. node server.js

You should see:  OK Connected to MongoDB - database "runyourownpace"
Then open http://localhost:3000 (website) and use Postman for the API.

## MongoDB Compass
Connect to  mongodb://127.0.0.1:27017  -> database "runyourownpace" has 5 collections:
users, products, orders, sessions, carts. (If you use Atlas, put its connection string in config.js and use it in Compass too.)

If MongoDB is not running / not installed, the server still works and saves to data.json instead
(it tells you so in the terminal: "Using data.json for now").

## Admin page
Open http://localhost:3000/admin (or log in as admin on the shop and click the "Admin" button).
Tabs: Users (add / edit / delete, change role, reset password), Products (add / edit / delete) and Orders (change status, delete).

## Test accounts
juan@example.com / juan1234 (customer) - admin@runyourownpace.com / admin123 (admin)

## Postman
Import postman/RunYourOwnPace.postman_collection.json

| Method | Endpoint | Who |
|---|---|---|
| GET | /api/products (?category= &sort=low/high &q=), /api/products/:slug | anyone |
| POST / PUT / DELETE | /api/products(/:slug) | admin |
| POST | /api/auth/register, /api/auth/login | anyone |
| GET | /api/auth/me | logged in |
| GET | /api/users (?q= &role=) | admin |
| POST | /api/users (create, can set role) | admin |
| GET / PUT / DELETE | /api/users/:id (admin = anyone, customer = own account; only admin can change role) | logged in |
| GET / PUT / DELETE | /api/cart (the saved bag, PUT body: {items:[{slug,qty}]}) | logged in |
| POST | /api/orders | anyone (logged in = saved to your account) |
| GET | /api/orders/mine, /api/orders/:id | logged in |
| GET | /api/orders | admin |
| PUT | /api/orders/:id/status | admin |
| DELETE | /api/orders/:id (cancel while "Placed") | owner / admin |
| GET | /api/images (shows which picture file matches each product) | anyone |

## Collections
users (id, name, email, salt, passwordHash, role) - products (_id = slug, cat, name, price, specs...) -
orders (id, orderNo, userId, items[], delivery, subtotal, discount, total, status) - sessions (_id = token, userId) - carts (_id = userId, items[{slug, qty}]). The bag is saved to carts whenever a logged-in user adds/changes/removes an item, and it is emptied when the order is placed.
Passwords are salted + hashed (crypto.scrypt). Order prices always come from the products collection. Promo code RUN10 = 10% off.
