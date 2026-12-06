import { Text, TouchableOpacity, View, ScrollView, Image } from 'react-native';
import LottieView from 'lottie-react-native';
import styles from '../Welcome/Welcomesty.jsx';
import React from 'react';
import { useNavigation } from '@react-navigation/native';

const Welcome = () => {
  const navigation = useNavigation();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.brandLockup}>
        <Image
          source={require('../../../assets/logo.png')}
          style={styles.brandLogo}
          resizeMode="contain"
        />
        <Text style={styles.title}>DK Chit Funds</Text>
      </View>

      <LottieView
        source={require('../../../animation/Revenue.json')}
        autoPlay
        loop={false}
        style={{ width: 290, height: 300, backgroundColor: 'transparent', }}
        resizeMode="contain"
      />

      <Text style={styles.mainText}>Hello !</Text>

      <Text style={styles.text2}>
        Welcome back! Please log {'\n'}in to continue
      </Text>

      <TouchableOpacity
        style={styles.pressablebtn}
        onPress={() => navigation.navigate('Login')}>
        <View style={styles.btn}>
          <Text style={styles.btntext}>LOGIN</Text>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
};

export default Welcome;
