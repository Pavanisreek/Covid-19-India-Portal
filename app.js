let express = require("express");
let app = express();
app.use(express.json());

let { open } = require("sqlite");
let sqlite3 = require("sqlite3");

let path = require("path");
let dbPath = path.join(__dirname, "covid19IndiaPortal.db");

let db = null;

let bcrypt = require("bcrypt");
let jsonWebToken = require("jsonwebtoken");

let initialize = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    });
    app.listen(5000, () => {
      console.log(`server is running at http://localhost:5000/`);
    });
  } catch (e) {
    console.log(`DB Error : ${e.message}`);
    process.exit(1);
  }
};

initialize();

let stateDb = (dbObject) => {
  return {
    stateId: dbObject.state_id,
    stateName: dbObject.state_name,
    population: dbObject.population,
  };
};

let districtDb = (dbObject) => {
  return {
    districtId: dbObject.district_id,
    districtName: dbObject.district_name,
    stateId: dbObject.state_id,
    cases: dbObject.cases,
    cured: dbObject.cured,
    active: dbObject.active,
    deaths: dbObject.deaths,
  };
};

function authenticationToken(request, response, next) {
  let jwtToken;
  let authHead = request.headers["authorization"];
  if (authHead !== undefined) {
    jwtToken = authHead.split(" ")[1];
  }
  if (jwtToken === undefined) {
    response.status(401);
    response.send("Invalid JWT Token");
  } else {
    let ai = jsonWebToken.verify(jwtToken, "MY_TOKEN", async (e, payload) => {
      if (e) {
        response.status(401);
        response.send("Invalid JWT Token");
      } else {
        next();
      }
    });
  }
}

app.post("/login/", async (request, response) => {
  let { username, password } = request.body;
  let loginQuery = `SELECT * FROM user WHERE username='${username}';`;
  let getData = await db.get(loginQuery);
  if (getData === undefined) {
    response.status(400);
    response.send("Invalid user");
  } else {
    let comparePwd = await bcrypt.compare(password, getData.password);
    if (comparePwd) {
      let payload = { username: username };
      let jwtToken = jsonWebToken.sign(payload, "MY_TOKEN");
      response.send({ jwtToken });
    } else {
      response.status(400);
      response.send("Invalid password");
    }
  }
});

app.get("/states/", authenticationToken, async (request, response) => {
  let a = `SELECT * FROM state;`;
  let b = await db.all(a);
  response.send(b.map((e) => stateDb(e)));
});

app.get("/states/:stateId/", authenticationToken, async (request, response) => {
  let { stateId } = request.params;
  let ass = `SELECT * FROM state WHERE state_id=${stateId};`;
  let bss = await db.get(ass);
  response.send(stateDb(bss));
});

app.post("/districts/", authenticationToken, async (request, response) => {
  let { stateId, districtName, cases, cured, active, deaths } = request.body;
  let au = `INSERT INTO district (state_id,district_name,cases,cured,active,deaths) 
  VALUES (${stateId},'${districtName}','${cases}','${cured}','${active}','${deaths}');`;
  await db.run(au);
  response.send("District Successfully Added");
});

app.get(
  "/districts/:districtId/",
  authenticationToken,
  async (request, response) => {
    let { districtId } = request.params;
    let ah = `SELECT * FROM district WHERE district_id=${districtId};`;
    let bh = await db.get(ah);
    response.send(districtDb(bh));
  }
);

app.put(
  "/districts/:districtId/",
  authenticationToken,
  async (request, response) => {
    let { districtId } = request.params;
    let { districtName, stateId, cases, cured, active, deaths } = request.body;
    let af = `UPDATE district
     SET district_name='${districtName}',state_id=${stateId},
     cases='${cases}',cured='${cured}',active='${active}',deaths='${deaths}'
     WHERE district_id=${districtId};`;
    await db.run(af);
    response.send("District Details Updated");
  }
);

app.delete(
  "/districts/:districtId/",
  authenticationToken,
  async (request, response) => {
    let { districtId } = request.params;
    let av = `DELETE FROM district WHERE district_id=${districtId};`;
    await db.run(av);
    response.send("District Removed");
  }
);

app.get(
  "/states/:stateId/stats/",
  authenticationToken,
  async (request, response) => {
    let { stateId } = request.params;
    let ak = `SELECT 
    SUM(cases),
    SUM(cured),
    SUM(active),
    SUM(deaths)
    FROM district WHERE state_id=${stateId};`;
    let bk = await db.get(ak);
    response.send({
      totalCases: bk["SUM(cases)"],
      totalCured: bk["SUM(cured)"],
      totalActive: bk["SUM(active)"],
      totalDeaths: bk["SUM(deaths)"],
    });
  }
);

module.exports = app;
