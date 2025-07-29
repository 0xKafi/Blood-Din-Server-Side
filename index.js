require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId} = require('mongodb');
const express = require('express')
const cors = require('cors')
const Stripe = require("stripe");

const app = express()
const port = process.env.PORT || 3000

app.use(cors())
app.use(express.json())
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

app.get('/', (req, res)=>{
    res.send('hello world')
})

const admin = require('firebase-admin');
const serviceAccount = require('./admin-key.json'); 

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});


const uri =  `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.b2jcn5g.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

const verifyToken = async(req, res, next)=>{
  const authHeader = req.headers.authorization;

  if(!authHeader || !authHeader.startsWith('Bearer ')){
    return res.status(401).json({message: 'Unauthorized: No token provided'});
  }
  const idToken = authHeader.split(' ')[1];

  try{
    const decodedToken = await admin.auth().verifyIdToken(idToken)
    req.firebaseUser = decodedToken;
    next()
  }
  catch(error){
    res.status(403).json({ message: 'Invalid or expired token' });
  }
}

app.post("/create-payment-intent", async (req, res) => {
  const { amount } = req.body;

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount, // in cents
      currency: "usd",
    });

    res.send({ clientSecret: paymentIntent.client_secret });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function run() {
  try {
    await client.connect();
    await client.db("admin").command({ ping: 1 });
    console.log("✅ You successfully connected to MongoDB!");

    const userCollection = client.db('bloodDinDB').collection('users')
    const requestCollection = client.db('bloodDinDB').collection('donationRequest')
    const blogCollection = client.db('bloodDinDB').collection('blog')
    const donationCollection = client.db('bloodDinDB').collection('fundDonation')

    app.post('/users', async(req, res)=>{
        const data = req.body;
        const result = await userCollection.insertOne(data);

        res.send(result)
    })

    app.get('/get-user-role', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const result = await userCollection.findOne(query)
      res.send({mgs: 'ok', role: result.role})
    })

    app.get('/users', verifyToken, async(req, res)=>{
      const query = { email : { $ne: req.firebaseUser.email }};
      const result = await userCollection.find(query).toArray()
      res.send(result)
    })
    
    app.patch('/change-role/:id',async (req, res)=>{
      const id = req.params.id
      const query = { _id: new ObjectId(id) }
      const update = {
        $set: req.body
      };
      const result = await userCollection.updateOne(query, update)
      res.send(result)
    })

      app.patch('/change-status/:id',async (req, res)=>{
      const id = req.params.id
      const query = { _id: new ObjectId(id) }
      const update = {
        $set: req.body
      };
      const result = await userCollection.updateOne(query, update)
      res.send(result)
    })

    app.get('/user', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const result = await userCollection.findOne(query)

      res.send(result)
    })

    app.patch('/user', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const update = {
        $set : req.body
      }
      const result = await userCollection.updateOne(query, update)
      res.send(result)
    })

    app.post('/create-donation', async(req, res)=>{
      const data = req.body
      const result = await requestCollection.insertOne(data);

      res.send(result)
    })

    app.get('/donor-donation-request', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const result = await requestCollection.find(query).toArray()

      res.send(result)
    })

      app.get('/recent-donation-request', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const result = await requestCollection.find(query).sort({date : 1}).limit(3).toArray()

      res.send(result)
    })

    app.delete('/delete-request/:id', async(req, res)=>{
      const id = req.params.id;
      const query = {_id: new ObjectId(id)}
      const result = await requestCollection.deleteOne(query)

      res.send(result)
    })

    app.patch('/update-request/:id', async(req, res)=>{
      const id = req.params.id;
      const query = {_id: new ObjectId(id)};
      const data = req.body
      const update = {
        $set : data
      }
      const result = await requestCollection.updateOne(query, update);

      res.send(result)
    })

    app.get('/recent-donation-request',verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const result = await requestCollection.find(query).sort({ date: -1, time: -1 }).limit(3).toArray()

      res.send(result)
    } )

    app.get('/all-donation-request', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}

      const admin = await userCollection.findOne(query)
      if(admin.role === 'admin' || admin.role === 'volunteer'){
        const result = await requestCollection.find().toArray()
        res.send(result)
      }
      else{
        res.send([])
      }
    })

    app.post('/add-blog', async(req, res)=>{
      const data = req.body;
      const result = await blogCollection.insertOne(data);
      res.send(result);
    })

    app.get('/get-blog', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}

      const admin = await userCollection.findOne(query)
      if(admin.role === 'admin' || admin.role === 'volunteer'){
        const result = await blogCollection.find().toArray()
        res.send(result)
      }
    })

    app.patch('/update-status/:id', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const admin = await userCollection.findOne(query)
      if(admin.role === 'admin'){
        const query = {_id : new ObjectId(req.params.id)};

        const update = {
          $set : req.body
        }
        const result = await blogCollection.updateOne(query, update)
        res.send(result)
      }
    })

    app.delete('/delete-blog/:id', verifyToken, async(req, res)=>{
      const query = {email: req.firebaseUser.email}
      const admin = await userCollection.findOne(query)

      if(admin.role === 'admin'){
        const query = {_id : new ObjectId(req.params.id)};
        const result = await blogCollection.deleteOne(query)
        res.send(result)
      }
    })

    app.get('/get-blogs', async(req, res)=>{
      const query = {status: 'published'}
      const result = await blogCollection.find(query).toArray()
      res.send(result)
    })

    app.get('/blog/:id' , async(req, res)=>{
      const query = {_id : new ObjectId(req.params.id)};
      const result = await blogCollection.findOne(query);
      res.send(result)
    })

    app.get('/blood-donation-requests', async(req, res)=>{
        const query = {status: 'pending'}

        const result = await requestCollection.find(query).toArray()
        res.send(result)
      })

      app.get('/blood-donation-request/:id', async(req, res)=>{
        const query = {_id : new ObjectId(req.params.id)}
        const result = await requestCollection.findOne(query)
        res.send(result)
      })

      app.patch('/add-donor-info/:id', verifyToken, async(req, res)=>{
        const query = {_id : new ObjectId(req.params.id)}
        const data = req.body;
        
        if(data.donor_email === req.firebaseUser.email){
          const update = {
            $set: data
          }
          const result = await requestCollection.updateOne(query, update)

          res.send(result)
        }

      })
      app.patch('/status-update/:id', verifyToken, async(req, res)=>{
        console.log('coming')
        const query = {_id : new ObjectId(req.params.id)}
        const data = req.body;

        const update = {
            $set: data
          }
          const result = await requestCollection.updateOne(query, update)
          res.send(result)
      })


      app.get('/search-donation-request', async(req, res)=>{
        const query = {status: 'pending'}
        const result = await requestCollection.find(query).toArray()
        res.send(result)
      })

      app.post('/save-donation-history', async(req, res)=>{
        const result = await donationCollection.insertOne(req.body);
        res.send(result)
      })

      app.get('/get-transaction-data', verifyToken, async(req, res)=>{
        const query ={email: req.firebaseUser.email}
        const result = await donationCollection.find(query).toArray();

        res.send(result)
      })

      app.get('/total-fund', async(req, res)=>{
        const result = await donationCollection.find(amount).toArray();

        res.send(result)
      })
      
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`✅ app listening on port ${port}`)
})