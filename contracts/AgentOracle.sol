// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/**
 * @title AgentOracle
 * @dev AI 预言机系统
 */
contract AgentOracle is AccessControl {
    using Counters for Counters.Counter;

    bytes32 public constant AGENT_ROLE = keccak256("AGENT_ROLE");
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    // 数据类型
    enum DataType {
        PRICE,
        VOLUME,
        SENTIMENT,
        CUSTOM
    }

    // 数据源
    struct DataSource {
        uint256 id;
        string name;
        DataType dataType;
        uint256 updateFrequency;
        uint256 deviationThreshold;
        uint256 lastUpdate;
        bool active;
    }

    // 数据点
    struct DataPoint {
        int256 value;
        uint256 timestamp;
        address submitter;
        bool verified;
        uint256 confidence;
    }

    // 状态变量
    mapping(uint256 => DataSource) public dataSources;
    mapping(uint256 => DataPoint[]) public dataPoints;
    mapping(address => bool) public consumers;
    mapping(uint256 => address[]) public sourceConsumers;

    Counters.Counter private _sourceId;

    uint256 public constant MIN_UPDATE_INTERVAL = 10 seconds;
    uint256 public constant MAX_HISTORY = 1000;

    // 事件
    event DataSourceRegistered(uint256 indexed sourceId, string name);
    event DataSubmitted(
        uint256 indexed sourceId,
        int256 value,
        uint256 timestamp,
        uint256 confidence
    );
    event AnomalyDetected(uint256 indexed sourceId, int256 value, string reason);
    event ConsumerRegistered(address indexed consumer);
    event ConsumerNotified(uint256 indexed sourceId, address consumer, int256 value);

    constructor(address _admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, _admin);
        _grantRole(ADMIN_ROLE, _admin);
        _grantRole(AGENT_ROLE, _admin);
    }

    /**
     * @dev 注册数据源
     */
    function registerDataSource(
        string calldata _name,
        DataType _dataType,
        uint256 _updateFrequency,
        uint256 _deviationThreshold
    ) external onlyRole(ADMIN_ROLE) returns (uint256) {
        require(_updateFrequency >= MIN_UPDATE_INTERVAL, "Frequency too low");

        _sourceId.increment();
        uint256 sourceId = _sourceId.current();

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

        return sourceId;
    }

    /**
     * @dev 提交数据
     */
    function submitData(
        uint256 _sourceId,
        int256 _value,
        uint256 _confidence,
        bytes calldata /* _signature */
    ) external onlyRole(AGENT_ROLE) {
        DataSource storage source = dataSources[_sourceId];
        require(source.active, "Source not active");
        require(
            block.timestamp >= source.lastUpdate + source.updateFrequency,
            "Too frequent"
        );

        // 异常检测
        if (detectAnomaly(_sourceId, _value)) {
            emit AnomalyDetected(_sourceId, _value, "Statistical anomaly");
            // 可以选择仍然接受但标记为异常
        }

        // 存储数据
        dataPoints[_sourceId].push(DataPoint({
            value: _value,
            timestamp: block.timestamp,
            submitter: msg.sender,
            verified: true,
            confidence: _confidence
        }));

        // 限制历史长度
        if (dataPoints[_sourceId].length > MAX_HISTORY) {
            // 移除最旧的数据
            // 实际实现需要数组操作
        }

        source.lastUpdate = block.timestamp;

        emit DataSubmitted(_sourceId, _value, block.timestamp, _confidence);

        // 通知消费者
        _notifyConsumers(_sourceId, _value);
    }

    /**
     * @dev 获取最新数据
     */
    function getData(uint256 _sourceId)
        external
        view
        returns (
            int256 value,
            uint256 timestamp,
            uint256 confidence,
            uint256 dataPointsCount
        )
    {
        require(dataSources[_sourceId].active, "Source not active");
        require(dataPoints[_sourceId].length > 0, "No data");

        DataPoint storage latest = dataPoints[_sourceId][dataPoints[_sourceId].length - 1];

        value = latest.value;
        timestamp = latest.timestamp;
        confidence = latest.confidence;
        dataPointsCount = dataPoints[_sourceId].length;
    }

    /**
     * @dev 获取历史数据
     */
    function getHistory(uint256 _sourceId, uint256 _limit)
        external
        view
        returns (DataPoint[] memory)
    {
        require(dataSources[_sourceId].active, "Source not active");

        uint256 length = dataPoints[_sourceId].length;
        uint256 returnLength = _limit > length ? length : _limit;

        DataPoint[] memory history = new DataPoint[](returnLength);

        for (uint256 i = 0; i < returnLength; i++) {
            history[i] = dataPoints[_sourceId][length - returnLength + i];
        }

        return history;
    }

    /**
     * @dev 异常检测
     */
    function detectAnomaly(uint256 _sourceId, int256 _value) public view returns (bool) {
        DataPoint[] storage history = dataPoints[_sourceId];

        if (history.length < 10) {
            return false;
        }

        // 计算移动平均
        int256 sum;
        for (uint256 i = history.length - 10; i < history.length; i++) {
            sum += history[i].value;
        }
        int256 ma = sum / int256(10);

        // 计算标准差
        int256 variance;
        for (uint256 i = history.length - 10; i < history.length; i++) {
            int256 diff = history[i].value - ma;
            variance += diff * diff;
        }
        int256 std = sqrt(variance / int256(10));

        // 3σ 检测
        int256 deviation = _value > ma ? _value - ma : ma - _value;
        int256 threshold = std * 3;

        return deviation > threshold;
    }

    /**
     * @dev 计算平均值
     */
    function calculateAverage(uint256 _sourceId, uint256 _period)
        external
        view
        returns (int256)
    {
        DataPoint[] storage history = dataPoints[_sourceId];
        require(history.length >= _period, "Not enough data");

        int256 sum;
        for (uint256 i = history.length - _period; i < history.length; i++) {
            sum += history[i].value;
        }

        return sum / int256(_period);
    }

    /**
     * @dev 注册消费者
     */
    function registerConsumer(uint256 _sourceId) external {
        consumers[msg.sender] = true;
        sourceConsumers[_sourceId].push(msg.sender);

        emit ConsumerRegistered(msg.sender);
    }

    /**
     * @dev 通知消费者
     */
    function _notifyConsumers(uint256 _sourceId, int256 _value) internal {
        address[] storage consumerList = sourceConsumers[_sourceId];

        for (uint256 i = 0; i < consumerList.length; i++) {
            // 实际实现应调用消费者的回调函数
            emit ConsumerNotified(_sourceId, consumerList[i], _value);
        }
    }

    /**
     * @dev 平方根
     */
    function sqrt(int256 x) internal pure returns (int256) {
        if (x <= 0) return 0;
        
        int256 z = (x + 1) / 2;
        int256 y = x;
        
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
        
        return y;
    }

    /**
     * @dev 获取数据源信息
     */
    function getDataSource(uint256 _sourceId) external view returns (DataSource memory) {
        return dataSources[_sourceId];
    }

    /**
     * @dev 获取数据点数量
     */
    function getDataPointCount(uint256 _sourceId) external view returns (uint256) {
        return dataPoints[_sourceId].length;
    }

    // 管理函数
    function deactivateSource(uint256 _sourceId) external onlyRole(ADMIN_ROLE) {
        dataSources[_sourceId].active = false;
    }

    function updateFrequency(
        uint256 _sourceId,
        uint256 _newFrequency
    ) external onlyRole(ADMIN_ROLE) {
        require(_newFrequency >= MIN_UPDATE_INTERVAL, "Frequency too low");
        dataSources[_sourceId].updateFrequency = _newFrequency;
    }
}
