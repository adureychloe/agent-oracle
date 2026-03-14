const { ethers } = require('ethers');
const OpenAI = require('openai');

/**
 * AI Oracle Agent
 * 预言机代理
 */
class OracleAgent {
    constructor(config) {
        this.oracle = config.oracle;
        this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
        this.wallet = new ethers.Wallet(config.privateKey, this.provider);
        
        this.openai = new OpenAI({
            apiKey: config.openaiKey
        });
        
        this.dataSources = config.dataSources || [];
        this.running = false;
        this.history = {};
    }

    /**
     * 启动 Agent
     */
    async start() {
        console.log(`🔮 Oracle Agent starting...`);
        this.running = true;
        
        // 为每个数据源启动采集
        for (const source of this.dataSources) {
            this.history[source.id] = [];
        }
        
        while (this.running) {
            for (const source of this.dataSources) {
                try {
                    await this.processSource(source);
                } catch (error) {
                    console.error(`❌ Source ${source.name} error: ${error.message}`);
                }
            }
            
            await this.sleep(this.getMinInterval());
        }
    }

    /**
     * 停止 Agent
     */
    stop() {
        console.log(`🛑 Oracle Agent stopping...`);
        this.running = false;
    }

    /**
     * 处理数据源
     */
    async processSource(source) {
        console.log(`\n📊 Processing ${source.name}`);
        
        // 1. 从多源采集
        const values = await this.collect(source);
        console.log(`Collected ${values.length} data points`);
        
        // 2. AI 聚合
        const analysis = await this.aggregate(values, source);
        console.log(`Consensus: ${analysis.consensusValue} (confidence: ${analysis.confidence}%)`);
        
        // 3. 异常检测
        const anomaly = await this.detectAnomaly(
            analysis.consensusValue,
            this.history[source.id],
            source
        );
        
        if (anomaly.isAnomaly) {
            console.log(`⚠️ Anomaly detected: ${anomaly.type}`);
            // 可以选择不提交或标记
        }
        
        // 4. 签名
        const signature = await this.sign(source.id, analysis.consensusValue);
        
        // 5. 提交链上
        if (!anomaly.isAnomaly || anomaly.confidence < 80) {
            await this.submit(source.id, analysis.consensusValue, analysis.confidence, signature);
            console.log(`✅ Data submitted to chain`);
        }
        
        // 6. 更新历史
        this.history[source.id].push({
            value: analysis.consensusValue,
            timestamp: Date.now()
        });
        
        // 保持历史长度
        if (this.history[source.id].length > 100) {
            this.history[source.id].shift();
        }
    }

    /**
     * 采集数据
     */
    async collect(source) {
        const values = [];
        
        for (const endpoint of source.endpoints) {
            try {
                const data = await this.fetch(endpoint);
                values.push({
                    source: endpoint.name,
                    value: data.value,
                    timestamp: data.timestamp,
                    reliability: endpoint.reliability
                });
            } catch (error) {
                console.error(`Failed to fetch from ${endpoint.name}: ${error.message}`);
            }
        }
        
        return values;
    }

    /**
     * 从端点获取数据
     */
    async fetch(endpoint) {
        // 模拟 API 调用
        // 实际应调用 CoinGecko, Binance, Coinbase 等 API
        
        const mockValue = 2000 + Math.random() * 100;
        
        return {
            value: mockValue,
            timestamp: Date.now()
        };
    }

    /**
     * AI 聚合
     */
    async aggregate(values, source) {
        const prompt = `
Analyze these data points and provide a consensus value:

Data Points:
${JSON.stringify(values, null, 2)}

Data Type: ${source.dataType}

Consider:
1. Source reliability weights
2. Data freshness (timestamp)
3. Outliers and anomalies
4. Market conditions

Provide JSON response:
{
    "consensusValue": number,
    "confidence": 0-100,
    "outliers": ["source1"],
    "reasoning": "explanation",
    "dataQuality": "high" | "medium" | "low"
}
`;

        const response = await this.openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: "You are a data quality analyst specializing in financial and blockchain data aggregation."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            temperature: 0.3
        });

        return JSON.parse(response.choices[0].message.content);
    }

    /**
     * 异常检测
     */
    async detectAnomaly(value, history, source) {
        // 统计方法
        const statistical = this.statisticalAnomaly(value, history);
        
        // AI 方法（可选）
        const aiResult = await this.aiAnomaly(value, history);
        
        return {
            isAnomaly: statistical.isAnomaly || aiResult.isAnomaly,
            type: aiResult.type || (statistical.isAnomaly ? 'statistical' : 'none'),
            confidence: Math.max(statistical.confidence, aiResult.confidence)
        };
    }

    /**
     * 统计异常检测
     */
    statisticalAnomaly(value, history) {
        if (history.length < 10) {
            return { isAnomaly: false, confidence: 0 };
        }
        
        // 计算移动平均
        const recent = history.slice(-10);
        const mean = recent.reduce((a, b) => a + b.value, 0) / recent.length;
        
        // 计算标准差
        const variance = recent.reduce((a, b) => a + Math.pow(b.value - mean, 2), 0) / recent.length;
        const std = Math.sqrt(variance);
        
        // Z-score
        const zScore = Math.abs((value - mean) / std);
        
        return {
            isAnomaly: zScore > 3,
            confidence: Math.min(100, zScore * 30)
        };
    }

    /**
     * AI 异常检测
     */
    async aiAnomaly(value, history) {
        if (history.length < 5) {
            return { isAnomaly: false, confidence: 0, type: 'none' };
        }
        
        const prompt = `
Detect anomalies in this data series:

Recent History: ${JSON.stringify(history.slice(-20).map(h => h.value))}
New Value: ${value}

Is this an anomaly? Respond with JSON:
{
    "isAnomaly": boolean,
    "confidence": 0-100,
    "type": "spike" | "drop" | "manipulation" | "error" | "normal"
}
`;

        try {
            const response = await this.openai.chat.completions.create({
                model: "gpt-4",
                messages: [
                    { role: "system", content: "You are an anomaly detection expert for financial data." },
                    { role: "user", content: prompt }
                ],
                temperature: 0.2
            });

            return JSON.parse(response.choices[0].message.content);
        } catch (error) {
            return { isAnomaly: false, confidence: 0, type: 'none' };
        }
    }

    /**
     * 签名数据
     */
    async sign(sourceId, value) {
        const message = ethers.solidityPackedKeccak256(
            ['uint256', 'int256', 'uint256'],
            [sourceId, Math.floor(value), Date.now()]
        );
        
        const signature = await this.wallet.signMessage(
            ethers.getBytes(message)
        );
        
        return signature;
    }

    /**
     * 提交链上
     */
    async submit(sourceId, value, confidence, signature) {
        // 调用合约
        // const tx = await this.oracle.submitData(
        //     sourceId,
        //     Math.floor(value),
        //     confidence,
        //     signature
        // );
        // await tx.wait();
        
        console.log(`📤 Submitted: source=${sourceId}, value=${value.toFixed(2)}, confidence=${confidence}%`);
    }

    /**
     * 获取最小间隔
     */
    getMinInterval() {
        const intervals = this.dataSources.map(s => s.updateFrequency || 60000);
        return Math.min(...intervals);
    }

    /**
     * 辅助函数
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// 启动脚本
async function main() {
    const agent = new OracleAgent({
        oracle: process.env.ORACLE_ADDRESS,
        rpcUrl: process.env.RPC_URL,
        privateKey: process.env.PRIVATE_KEY,
        openaiKey: process.env.OPENAI_KEY,
        dataSources: [
            {
                id: 1,
                name: 'ETH/USD Price',
                dataType: 'price',
                updateFrequency: 60000,
                endpoints: [
                    { name: 'CoinGecko', reliability: 0.9 },
                    { name: 'Binance', reliability: 0.95 },
                    { name: 'Coinbase', reliability: 0.9 }
                ]
            },
            {
                id: 2,
                name: 'BTC/USD Price',
                dataType: 'price',
                updateFrequency: 60000,
                endpoints: [
                    { name: 'CoinGecko', reliability: 0.9 },
                    { name: 'Binance', reliability: 0.95 }
                ]
            }
        ]
    });

    await agent.start();
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { OracleAgent };
