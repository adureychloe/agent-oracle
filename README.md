# Agent Oracle

> 🔮 AI 预言机

**AI-Powered Decentralized Oracle System**

## 为什么需要 Agent Oracle？

- 传统预言机数据源单一
- 数据质量参差不齐
- 异常检测不及时
- 复杂数据难以处理
- 实时性不足

## 功能特性

- ✅ **AI 数据聚合** - 多源数据智能融合
- ✅ **异常检测** - 实时识别异常数据
- ✅ **自动修正** - AI 纠正数据偏差
- ✅ **链上验证** - 签名验证数据真实性
- ✅ **实时更新** - 高频数据推送
- ✅ **复杂数据** - 支持非结构化数据

## 快速开始

### 部署合约

```bash
npm install
npm run compile
npm run deploy
```

### 注册数据源

```javascript
await oracle.registerDataSource({
    name: "ETH Price",
    dataType: "price",
    sources: ["CoinGecko", "Binance", "Coinbase"],
    updateFrequency: 60 // 秒
});
```

### 启动 Agent

```bash
npm run agent
```

## 架构

```
┌──────────────────────────────────────────────────┐
│               Oracle Agent                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │ 数据采集  │  │ AI 分析  │  │ 异常检测  │       │
│  │(Fetch)   │  │(Process) │  │(Detect)  │       │
│  └──────────┘  └──────────┘  └──────────┘       │
└────────────────────┬─────────────────────────────┘
                     │
                     ▼
┌──────────────────────────────────────────────────┐
│         Agent Oracle (智能合约)                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │ 数据存储  │  │ 验证器   │  │ 回调      │       │
│  └──────────┘  └──────────┘  └──────────┘       │
└────────────────────┬─────────────────────────────┘
                     │
         ┌───────────┼───────────┐
         ▼           ▼           ▼
    ┌─────────┐ ┌─────────┐ ┌─────────┐
    │DeFi App │ │  NFT    │ │  Game   │
    │(Price)  │ │(Rarity) │ │(State)  │
    └─────────┘ └─────────┘ └─────────┘
```

## 合约架构

```
contracts/
├── AgentOracle.sol        # 主合约
├── DataValidator.sol      # 数据验证
├── AnomalyDetector.sol    # 异常检测
└── interfaces/
    └── IOracle.sol
```

## 核心功能

### 1. 注册数据源

```solidity
function registerDataSource(
    string calldata _name,
    DataType _dataType,
    uint256 _updateFrequency,
    uint256 _deviationThreshold
) external returns (uint256 sourceId) {
    sourceId = ++sourceCounter;
    
    dataSources[sourceId] = DataSource({
        id: sourceId,
        name: _name,
        dataType: _dataType,
        updateFrequency: _updateFrequency,
        deviationThreshold: _deviationThreshold,
        lastUpdate: 0,
        active: true
    });
    
    emit DataSourceRegistered(sourceId, _name);
}
```

### 2. 提交数据

```solidity
function submitData(
    uint256 _sourceId,
    int256 _value,
    uint256 _timestamp,
    bytes calldata _signature,
    bytes calldata _aiProof
) external onlyAgent {
    DataSource storage source = dataSources[_sourceId];
    require(source.active, "Source not active");
    
    // 验证签名
    require(verifySignature(_sourceId, _value, _timestamp, _signature), "Invalid signature");
    
    // AI 异常检测
    require(!detectAnomaly(_sourceId, _value, _aiProof), "Anomaly detected");
    
    // 存储数据
    dataPoints[_sourceId].push(DataPoint({
        value: _value,
        timestamp: _timestamp,
        submitter: msg.sender,
        verified: true
    }));
    
    source.lastUpdate = block.timestamp;
    
    // 触发回调
    _notifyConsumers(_sourceId, _value);
    
    emit DataSubmitted(_sourceId, _value, _timestamp);
}
```

### 3. 获取数据

```solidity
function getData(uint256 _sourceId) 
    external 
    view 
    returns (
        int256 value,
        uint256 timestamp,
        uint256 confidence
    ) 
{
    DataPoint[] storage points = dataPoints[_sourceId];
    require(points.length > 0, "No data");
    
    DataPoint storage latest = points[points.length - 1];
    
    value = latest.value;
    timestamp = latest.timestamp;
    confidence = calculateConfidence(_sourceId);
}
```

### 4. AI 异常检测

```solidity
function detectAnomaly(
    uint256 _sourceId,
    int256 _value,
    bytes calldata _aiProof
) internal view returns (bool) {
    DataPoint[] storage history = dataPoints[_sourceId];
    
    if (history.length < 10) return false; // 数据不足
    
    // 计算移动平均
    int256 ma = calculateMovingAverage(_sourceId, 10);
    
    // 计算标准差
    int256 std = calculateStdDev(_sourceId, 10);
    
    // 检测异常（3σ 规则）
    int256 deviation = _value > ma ? _value - ma : ma - _value;
    
    return deviation > std * 3;
}
```

## Agent 实现

### 数据采集

```javascript
class DataCollector {
    async collect(dataSource) {
        const values = [];
        
        // 从多个源采集
        for (const source of dataSource.sources) {
            const value = await this.fetchFromSource(source, dataSource.dataType);
            values.push({
                source: source,
                value: value,
                timestamp: Date.now()
            });
        }
        
        return values;
    }
    
    async fetchFromSource(source, dataType) {
        switch (source) {
            case 'CoinGecko':
                return await this.coinGecko.getPrice(dataType);
            case 'Binance':
                return await this.binance.getPrice(dataType);
            case 'Coinbase':
                return await this.coinbase.getPrice(dataType);
        }
    }
}
```

### AI 分析

```javascript
class DataAnalyzer {
    async aggregate(values, dataType) {
        const prompt = `
Analyze these data points and provide a consensus value:

Data Points:
${JSON.stringify(values, null, 2)}

Data Type: ${dataType}

Consider:
1. Source reliability
2. Data freshness
3. Outliers
4. Market conditions

Provide JSON response:
{
    "consensusValue": number,
    "confidence": 0-100,
    "outliers": ["source1"],
    "reasoning": "explanation",
    "anomalies": ["anomaly1"]
}
`;

        const response = await this.openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: "You are a data quality analyst specializing in financial data."
                },
                {
                    role: "user",
                    content: prompt
                }
            ]
        });

        return JSON.parse(response.choices[0].message.content);
    }
}
```

### 异常检测

```javascript
class AnomalyDetector {
    detect(value, history) {
        // 统计方法
        const statistical = this.statisticalAnomaly(value, history);
        
        // AI 方法
        const aiAnomaly = this.aiAnomaly(value, history);
        
        // 组合结果
        return statistical || aiAnomaly;
    }
    
    statisticalAnomaly(value, history) {
        const mean = this.mean(history);
        const std = this.stdDev(history);
        
        // Z-score 检测
        const zScore = Math.abs((value - mean) / std);
        
        return zScore > 3; // 3σ 异常
    }
    
    async aiAnomaly(value, history) {
        // 使用 AI 检测异常模式
        const prompt = `
Detect anomalies in this data series:

History: ${JSON.stringify(history.slice(-20))}
New Value: ${value}

Is this an anomaly? Respond with JSON:
{
    "isAnomaly": boolean,
    "confidence": 0-100,
    "type": "spike" | "drop" | "manipulation" | "error" | "normal"
}
`;

        const response = await this.openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                { role: "system", content: "You are an anomaly detection expert." },
                { role: "user", content: prompt }
            ]
        });

        const result = JSON.parse(response.choices[0].message.content);
        return result.isAnomaly && result.confidence > 70;
    }
}
```

### 数据签名

```javascript
class DataSigner {
    async sign(sourceId, value, timestamp) {
        const message = ethers.solidityPackedKeccak256(
            ['uint256', 'int256', 'uint256'],
            [sourceId, value, timestamp]
        );
        
        const signature = await this.wallet.signMessage(
            ethers.getBytes(message)
        );
        
        return signature;
    }
}
```

## Agent 主循环

```javascript
class OracleAgent {
    async start() {
        while (this.running) {
            for (const source of this.dataSources) {
                // 1. 采集数据
                const values = await this.collector.collect(source);
                
                // 2. AI 聚合
                const analysis = await this.analyzer.aggregate(values, source.dataType);
                
                // 3. 异常检测
                const isAnomaly = this.detector.detect(
                    analysis.consensusValue,
                    this.history[source.id]
                );
                
                if (!isAnomaly) {
                    // 4. 签名
                    const signature = await this.signer.sign(
                        source.id,
                        analysis.consensusValue,
                        Date.now()
                    );
                    
                    // 5. 提交链上
                    await this.submitToChain(
                        source.id,
                        analysis.consensusValue,
                        signature
                    );
                    
                    // 6. 更新历史
                    this.history[source.id].push(analysis.consensusValue);
                }
            }
            
            await sleep(this.interval);
        }
    }
}
```

## 前端功能

- 📊 数据源管理
- 🔮 实时数据展示
- 📈 历史数据图表
- ⚠️ 异常警报
- 🔗 消费者集成
- 📋 验证记录

## 技术栈

- **合约**: Solidity + Hardhat
- **Agent**: Node.js + OpenAI
- **数据源**: CoinGecko/Binance/Coinbase
- **前端**: Next.js + wagmi

## 黑客松信息

- **赛道**: AI + Infrastructure
- **创新点**: AI 数据聚合 + 异常检测
- **演示**: 多源采集 → AI 分析 → 链上提交

## 安全机制

- ✅ 多源验证
- ✅ 签名验证
- ✅ 异常过滤
- ✅ 数据溯源
- ✅ 审计

## License

MIT
